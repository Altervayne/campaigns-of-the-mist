// -- Testing Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { ELEMENT_WINDOW_CASCADE_PX, ELEMENT_WINDOW_ORIGIN, placeElementWindow } from './elementWindowPlacement';

const viewport = { width: 1600, height: 900 };
const size = { width: 320, height: 420 };
const anchor = { left: 100, top: 200, right: 300, bottom: 240, width: 200, height: 40 };
const step = ELEMENT_WINDOW_CASCADE_PX;

describe('placeElementWindow', () => {
   it('falls back to the workspace origin when nothing occupies it', () => {
      expect(placeElementWindow(null, size, [], viewport)).toEqual(ELEMENT_WINDOW_ORIGIN);
   });

   it('steps past every open window already sitting on its spot', () => {
      const { x, y } = ELEMENT_WINDOW_ORIGIN;
      const occupied = [{ x, y }, { x: x + step, y: y + step }];
      expect(placeElementWindow(null, size, occupied, viewport)).toEqual({ x: x + 2 * step, y: y + 2 * step });
   });

   it('reuses a freed cascade slot instead of stacking on the last window', () => {
      const { x, y } = ELEMENT_WINDOW_ORIGIN;
      const occupied = [{ x: x + step, y: y + step }, { x: x + 2 * step, y: y + 2 * step }];
      expect(placeElementWindow(null, size, occupied, viewport)).toEqual(ELEMENT_WINDOW_ORIGIN);
   });

   it('ignores open windows that sit elsewhere', () => {
      expect(placeElementWindow(null, size, [{ x: 800, y: 400 }], viewport)).toEqual(ELEMENT_WINDOW_ORIGIN);
   });

   it('opens beside the anchor when it fits on the right', () => {
      const placed = placeElementWindow(anchor, size, [], viewport);
      expect(placed.x).toBeGreaterThanOrEqual(anchor.right);
      expect(placed.y).toBe(anchor.top);
   });

   it('opens on the left of an anchor near the right edge', () => {
      const edge = { ...anchor, left: 1400, right: 1590 };
      const placed = placeElementWindow(edge, size, [], viewport);
      expect(placed.x + size.width).toBeLessThanOrEqual(edge.left);
   });
});
