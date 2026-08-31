// -- Type Imports --
import type { Viewport } from '@/lib/types/board';

/*
 * A Map is a tree of nodes; each node is one authored image plus its own camera. The tree edge is
 * `parentMapId` (null = a root map). B1 renders every image as a single texture, so a node needs
 * only its source-image pointer, natural dimensions, and a saved viewport - descent, scale, and pins
 * arrive in later slices. The whole node persists inline in the `maps` store (no sub-tables yet).
 */

/** A source image's natural pixel dimensions, measured at import. */
export interface MapDims {
   width: number;
   height: number;
}

/**
 * The tile plan for an oversized map (source long edge over the single-image cap). A small overview
 * texture is always resident; full-res tiles cover the visible region only once zoomed past overview
 * resolution. Present only on oversized nodes - a common-case map leaves this null and renders one
 * `<img>`.
 */
export interface MapTileset {
   /** Full-res tile edge in source pixels. */
   tileSize: number;
   /** Tile columns across the source ({@link MapNode.dims} width / {@link tileSize}, rounded up). */
   cols: number;
   /** Tile rows down the source. */
   rows: number;
   /** The downscaled overview's dimensions (the always-resident base texture). */
   overview: MapDims;
   /** Generation state: `pending` while the worker runs, `ready` once every tile is stored, `error` on failure. */
   status: 'pending' | 'ready' | 'error';
}

/** An axis-aligned rectangle in the parent node's source (level-0) pixel space. */
export interface MapRegionBounds {
   x: number;
   y: number;
   width: number;
   height: number;
}

/**
 * A region: a rectangle on a PARENT node that opens a CHILD map when entered. The child is a full
 * {@link MapNode} in its own right (its own image, tileset, regions), linked back by `parentMapId`.
 * Entering a region is navigation within the same map tab - descending the tree - not a new tab.
 */
export interface MapRegion {
   /** Stable region id (cuid). */
   id: string;
   /** The node this region is drawn on. */
   parentMapId: string;
   /** The child node this region opens. */
   childMapId: string;
   /** The region's rectangle in the parent's source (level-0) pixel space. */
   bounds: MapRegionBounds;
   /** Optional label shown on the region and in the breadcrumb crumb. */
   label: string;
   /** Epoch ms the region was created. */
   createdAt: number;
   /** Epoch ms of the last mutation. */
   updatedAt: number;
}

/** One map node: an image and the camera onto it, positioned in a tree by {@link MapNode.parentMapId}. */
export interface MapNode {
   /** Stable node id (cuid). */
   id: string;
   /** Parent node id, or `null` for a root map. Every B1 map is a root. */
   parentMapId: string | null;
   /** Display name, shown on the tab. */
   name: string;
   /** Content-addressed `mapAssets` hash of the source image, or `null` before one is imported. */
   imageAssetHash: string | null;
   /** The source image's natural dimensions, or `null` before one is imported. */
   dims: MapDims | null;
   /** The tile plan for an oversized image, or `null`/absent for a common-case single-texture map. */
   tileset?: MapTileset | null;
   /** Last saved camera, or `null` to fit-on-open. */
   viewport: Viewport | null;
   /** Sibling sort key among nodes sharing a parent. */
   order: number;
   /** Epoch ms the node was created. */
   createdAt: number;
   /** Epoch ms of the last mutation. */
   updatedAt: number;
}
