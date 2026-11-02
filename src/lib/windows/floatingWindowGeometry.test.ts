import { describe, expect, it } from 'vitest';
import { seedWindowPosition } from './floatingWindowGeometry';

const MARGIN = 16;
const SIZE = { width: 300, height: 400 };

describe('seedWindowPosition', () => {
   it('keeps a window fully inside viewport bounds at any anchor', () => {
      const viewport = { left: 0, top: 0, width: 1200, height: 800 };
      const anchors = [-500, 0, 16, 400, 900, 1199, 5000];
      for (const x of anchors) {
         for (const y of anchors) {
            const { left, top } = seedWindowPosition({ x, y }, SIZE, viewport, MARGIN);
            expect(left).toBeGreaterThanOrEqual(MARGIN);
            expect(top).toBeGreaterThanOrEqual(MARGIN);
            expect(left + SIZE.width).toBeLessThanOrEqual(viewport.width - MARGIN);
            expect(top + SIZE.height).toBeLessThanOrEqual(viewport.height - MARGIN);
         }
      }
   });

   it('leaves an anchor that already fits untouched', () => {
      const viewport = { left: 0, top: 0, width: 1200, height: 800 };
      expect(seedWindowPosition({ x: 200, y: 120 }, SIZE, viewport, MARGIN)).toEqual({ left: 200, top: 120 });
   });

   it('matches the surface clamp for an offset rect', () => {
      const rect = { left: 240, top: 60, width: 900, height: 700 };
      // Low corner pulls to the margin; high corner pulls back by size + margin.
      expect(seedWindowPosition({ x: 0, y: 0 }, SIZE, rect, MARGIN)).toEqual({ left: 256, top: 76 });
      expect(seedWindowPosition({ x: 5000, y: 5000 }, SIZE, rect, MARGIN)).toEqual({
         left: 240 + 900 - 300 - 16,
         top: 60 + 700 - 400 - 16,
      });
      expect(seedWindowPosition({ x: 500, y: 300 }, SIZE, rect, MARGIN)).toEqual({ left: 500, top: 300 });
   });

   it('pins a window larger than the bounds to the top-left margin', () => {
      const small = { left: 100, top: 50, width: 200, height: 250 };
      expect(seedWindowPosition({ x: 150, y: 150 }, SIZE, small, MARGIN)).toEqual({ left: 116, top: 66 });
      expect(seedWindowPosition({ x: 9000, y: 9000 }, SIZE, small, MARGIN)).toEqual({ left: 116, top: 66 });
   });
});
