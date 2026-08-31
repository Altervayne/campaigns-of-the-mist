// -- Camera Imports --
import { screenToWorld } from '@/lib/board/boardCoordinates';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapDims, MapTileset } from '@/lib/types/map';

/*
 * Pure geometry for the oversized-map tile system. An image whose long edge exceeds the single-image
 * cap renders as an always-resident downscaled overview plus full-res tiles for the visible region.
 * These helpers decide the cap, the overview size, the tile grid, when full-res kicks in, and which
 * tiles a viewport covers. No decoding, no storage - just numbers - so they unit-test like the camera.
 */

/** Long-edge threshold: at or under this, a source renders as one texture (no tiling). */
export const SINGLE_IMAGE_CAP = 8192;

/** Full-res tile edge in source pixels. Large tiles keep the mounted element count viewport-bounded. */
export const TILE_SIZE = 2048;

/** The overview texture's maximum long edge; the whole source downscaled to this is always resident. */
export const OVERVIEW_MAX_EDGE = 4096;

/** Whether a source needs tiling (its long edge exceeds {@link SINGLE_IMAGE_CAP}). */
export function isOversized(dims: MapDims): boolean {
   return Math.max(dims.width, dims.height) > SINGLE_IMAGE_CAP;
}

/** The overview dimensions for a source: the whole image scaled so its long edge is {@link OVERVIEW_MAX_EDGE}. */
export function overviewDims(dims: MapDims): MapDims {
   const scale = Math.min(1, OVERVIEW_MAX_EDGE / Math.max(dims.width, dims.height));
   return { width: Math.max(1, Math.round(dims.width * scale)), height: Math.max(1, Math.round(dims.height * scale)) };
}

/** The full-res tile grid for a source: columns/rows of {@link TILE_SIZE} tiles covering it. */
export function tileGrid(dims: MapDims): { cols: number; rows: number; tileSize: number } {
   return {
      cols: Math.ceil(dims.width / TILE_SIZE),
      rows: Math.ceil(dims.height / TILE_SIZE),
      tileSize: TILE_SIZE,
   };
}

/** Builds the initial (pending) tileset descriptor stored on an oversized map at import. */
export function buildTileset(dims: MapDims): MapTileset {
   const grid = tileGrid(dims);
   return { tileSize: grid.tileSize, cols: grid.cols, rows: grid.rows, overview: overviewDims(dims), status: 'pending' };
}

/** Total full-res tile count for a grid (the progress denominator). */
export function totalTiles(tileset: MapTileset): number {
   return tileset.cols * tileset.rows;
}

/** Content-addressed key for one full-res tile, shared/dedup'd by the source image hash. */
export function tileKey(sourceHash: string, col: number, row: number): string {
   return `${sourceHash}/${col}_${row}`;
}

/** Content-addressed key for a source's overview texture. */
export function overviewKey(sourceHash: string): string {
   return `${sourceHash}/ov`;
}

/**
 * Whether the camera has zoomed past the overview's native resolution, so full-res tiles should mount.
 * The overview is sharp up to the zoom at which its pixels map 1:1 with the screen; beyond that it
 * upscales and the tiles take over. Threshold = overview long edge / source long edge.
 */
export function showFullRes(zoom: number, dims: MapDims, overview: MapDims): boolean {
   const threshold = Math.max(overview.width, overview.height) / Math.max(dims.width, dims.height);
   return zoom > threshold;
}

/** One full-res tile positioned in source (world) space; edge tiles are clamped to the source bounds. */
export interface TilePlacement {
   col: number;
   row: number;
   worldX: number;
   worldY: number;
   worldW: number;
   worldH: number;
}

/**
 * The full-res tiles covering the viewport, center-out (nearest the view center first, so the eye's
 * focus sharpens first). `clip` is the surface's screen size; `dims` the source size; `grid` the tile
 * grid. Off-screen tiles are excluded, so the mounted count tracks the viewport, not the map.
 */
export function visibleTiles(
   viewport: Viewport,
   clip: { width: number; height: number },
   dims: MapDims,
   grid: { cols: number; rows: number; tileSize: number },
): TilePlacement[] {
   const origin = { left: 0, top: 0 };
   const topLeft = screenToWorld(0, 0, origin, viewport);
   const bottomRight = screenToWorld(clip.width, clip.height, origin, viewport);

   const minCol = Math.max(0, Math.floor(topLeft.x / grid.tileSize));
   const maxCol = Math.min(grid.cols - 1, Math.floor(bottomRight.x / grid.tileSize));
   const minRow = Math.max(0, Math.floor(topLeft.y / grid.tileSize));
   const maxRow = Math.min(grid.rows - 1, Math.floor(bottomRight.y / grid.tileSize));

   const placements: TilePlacement[] = [];
   for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
         const worldX = col * grid.tileSize;
         const worldY = row * grid.tileSize;
         placements.push({
            col,
            row,
            worldX,
            worldY,
            // Clamp the trailing column/row to the source bounds so an edge tile is not stretched.
            worldW: Math.min(grid.tileSize, dims.width - worldX),
            worldH: Math.min(grid.tileSize, dims.height - worldY),
         });
      }
   }

   // Center-out: the view center in world space, tiles sorted by distance of their own center to it.
   const centerX = (topLeft.x + bottomRight.x) / 2;
   const centerY = (topLeft.y + bottomRight.y) / 2;
   return placements.sort((a, b) => {
      const da = (a.worldX + a.worldW / 2 - centerX) ** 2 + (a.worldY + a.worldH / 2 - centerY) ** 2;
      const db = (b.worldX + b.worldW / 2 - centerX) ** 2 + (b.worldY + b.worldH / 2 - centerY) ** 2;
      return da - db;
   });
}
