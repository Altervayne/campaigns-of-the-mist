// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import {
   SINGLE_IMAGE_CAP,
   buildTileset,
   isOversized,
   overviewDims,
   showFullRes,
   tileGrid,
   tileKey,
   totalTiles,
   visibleTiles,
} from './mapTiling';

/*
 * The tile geometry, pinned. These numbers drive generation (grid, overview) and render (culling,
 * full-res threshold), so a drift here would silently mis-size or mis-cull tiles.
 */

describe('isOversized', () => {
   it('leaves a source at or under the cap untiled', () => {
      expect(isOversized({ width: SINGLE_IMAGE_CAP, height: 4000 })).toBe(false);
      expect(isOversized({ width: 8000, height: 6000 })).toBe(false);
   });
   it('tiles a source over the cap on either edge', () => {
      expect(isOversized({ width: 12000, height: 3000 })).toBe(true);
      expect(isOversized({ width: 3000, height: 9000 })).toBe(true);
   });
});

describe('overviewDims', () => {
   it('scales the long edge to the overview max, preserving aspect', () => {
      expect(overviewDims({ width: 12000, height: 9000 })).toEqual({ width: 4096, height: 3072 });
   });
});

describe('tileGrid / buildTileset', () => {
   it('covers a 16k source in a bounded tile count', () => {
      const grid = tileGrid({ width: 16000, height: 16000 });
      expect(grid).toEqual({ cols: 8, rows: 8, tileSize: 2048 });
      const ts = buildTileset({ width: 16000, height: 16000 });
      expect(totalTiles(ts)).toBe(64);
      expect(ts.status).toBe('pending');
   });
});

describe('tileKey', () => {
   it('namespaces a tile under its source hash so tiles dedup and GC by reference', () => {
      expect(tileKey('abc123', 2, 3)).toBe('abc123/2_3');
   });
});

describe('showFullRes', () => {
   const dims = { width: 12000, height: 9000 };
   const ov = overviewDims(dims); // 4096x3072 -> threshold 4096/12000 ≈ 0.341
   it('holds the overview while zoomed out', () => {
      expect(showFullRes(0.1, dims, ov)).toBe(false);
   });
   it('mounts full-res tiles once past the overview resolution', () => {
      expect(showFullRes(0.5, dims, ov)).toBe(true);
   });
});

describe('visibleTiles', () => {
   const dims = { width: 12000, height: 9000 };
   const grid = tileGrid(dims);

   it('returns only the tiles overlapping the viewport, not the whole grid', () => {
      // Zoomed to full-res, a small clip over the top-left corner covers a handful of tiles, never 42.
      const viewport = { x: 0, y: 0, zoom: 1 };
      const tiles = visibleTiles(viewport, { width: 800, height: 600 }, dims, grid);
      expect(tiles.length).toBeGreaterThan(0);
      expect(tiles.length).toBeLessThan(grid.cols * grid.rows);
      expect(tiles.every((t) => t.col >= 0 && t.row >= 0)).toBe(true);
   });

   it('clamps the trailing tile to the source bounds', () => {
      // Frame the far bottom-right so the last column/row is visible and must be clamped smaller than 2048.
      const viewport = { x: -(dims.width - 400), y: -(dims.height - 300), zoom: 1 };
      const tiles = visibleTiles(viewport, { width: 800, height: 600 }, dims, grid);
      const last = tiles.find((t) => t.col === grid.cols - 1 && t.row === grid.rows - 1);
      expect(last).toBeTruthy();
      expect(last!.worldW).toBeLessThanOrEqual(2048);
      expect(last!.worldW).toBe(dims.width - (grid.cols - 1) * 2048);
   });
});
