// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { clampZoom, fitViewport, zoomToCursor, MAP_MAX_ZOOM, MAP_MIN_ZOOM } from './mapCamera';

/*
 * The map camera, pinned. The board helpers cover screen<->world; these three diverge from the board
 * (wider zoom range, image-not-item fit), so they carry their own tests.
 */

describe('clampZoom', () => {
   it('holds a value inside the wide map range unchanged', () => {
      expect(clampZoom(1)).toBe(1);
      expect(clampZoom(0.1)).toBeCloseTo(0.1);
   });

   it('clamps below the min and above the max', () => {
      expect(clampZoom(0.0001)).toBe(MAP_MIN_ZOOM);
      expect(clampZoom(1000)).toBe(MAP_MAX_ZOOM);
   });
});

describe('zoomToCursor', () => {
   it('keeps the world point under the cursor fixed across a zoom', () => {
      const viewport = { x: 0, y: 0, zoom: 1 };
      const [localX, localY] = [400, 300];
      // The world point currently under the cursor.
      const worldX = (localX - viewport.x) / viewport.zoom;
      const worldY = (localY - viewport.y) / viewport.zoom;

      const next = zoomToCursor(viewport, localX, localY, 2);
      // That same world point must still project to the cursor after the zoom.
      expect(next.x + worldX * next.zoom).toBeCloseTo(localX);
      expect(next.y + worldY * next.zoom).toBeCloseTo(localY);
      expect(next.zoom).toBe(2);
   });
});

describe('fitViewport', () => {
   it('frames a large image below the board max zoom and centers it', () => {
      const dims = { width: 12000, height: 9000 };
      const clip = { width: 800, height: 600 };
      const vp = fitViewport(dims, clip, 0);

      // Width-bound: 800 / 12000. Well below the board's MAX_ZOOM of 2.
      expect(vp.zoom).toBeCloseTo(800 / 12000);
      // The image center lands at the clip center.
      expect(vp.x + (dims.width / 2) * vp.zoom).toBeCloseTo(clip.width / 2);
      expect(vp.y + (dims.height / 2) * vp.zoom).toBeCloseTo(clip.height / 2);
   });

   it('returns the origin viewport for a zero-size clip (no NaN on first frame)', () => {
      expect(fitViewport({ width: 100, height: 100 }, { width: 0, height: 0 })).toEqual({ x: 0, y: 0, zoom: 1 });
   });
});
