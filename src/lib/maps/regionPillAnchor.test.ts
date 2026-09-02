import { describe, expect, it } from 'vitest';

import { pillScreenAnchor } from './regionPillAnchor';

const SURFACE = { width: 800, height: 600 };
const INSET = 8;

describe('pillScreenAnchor', () => {
   it('anchors at the box top-left plus the inset when fully on-screen', () => {
      expect(pillScreenAnchor({ x: 100, y: 120, width: 200, height: 150 }, SURFACE, INSET)).toEqual({ left: 108, top: 128 });
   });

   it('clamps the anchor into the surface when the top-left corner is off-screen but the box overlaps', () => {
      // Corner off the top-left, box still overlapping: anchor pinned to the inset edge.
      expect(pillScreenAnchor({ x: -50, y: -40, width: 200, height: 150 }, SURFACE, INSET)).toEqual({ left: 8, top: 8 });
   });

   it('clamps against the far edges when the corner is past the bottom-right', () => {
      // Corner beyond the surface but the box still pokes into view from the bottom-right.
      expect(pillScreenAnchor({ x: 795, y: 595, width: 100, height: 100 }, SURFACE, INSET)).toEqual({ left: 792, top: 592 });
   });

   it('returns null when the box is fully off the left/top', () => {
      expect(pillScreenAnchor({ x: -300, y: 100, width: 200, height: 150 }, SURFACE, INSET)).toBeNull();
      expect(pillScreenAnchor({ x: 100, y: -300, width: 200, height: 150 }, SURFACE, INSET)).toBeNull();
   });

   it('returns null when the box is fully off the right/bottom', () => {
      expect(pillScreenAnchor({ x: 900, y: 100, width: 200, height: 150 }, SURFACE, INSET)).toBeNull();
      expect(pillScreenAnchor({ x: 100, y: 700, width: 200, height: 150 }, SURFACE, INSET)).toBeNull();
   });

   it('treats a box touching the edge as off-screen (no shared area)', () => {
      // Box's right edge exactly at x=0: no overlap.
      expect(pillScreenAnchor({ x: -200, y: 100, width: 200, height: 150 }, SURFACE, INSET)).toBeNull();
   });
});
