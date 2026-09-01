// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { regionCentroidWorld, regionContainsWorld, regionWorldAABB } from './regionGeometry';

// -- Type Imports --
import type { MapRegion, RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * The region geometry, pinned - especially the FROZEN undo order (translate, rotate, then divide-by-scale
 * LAST) on rotated + non-uniformly scaled shapes, and inside-shape-not-bounding-box for the ellipse.
 */

function region(shape: RegionShape, transform: RegionTransform): MapRegion {
   return { id: 'r', parentMapId: 'p', childMapId: 'c', shape, transform, label: '', createdAt: 0, updatedAt: 0 };
}
const RECT: RegionShape = { kind: 'rect' };
const ELLIPSE: RegionShape = { kind: 'ellipse' };
const xf = (x: number, y: number, scaleX: number, scaleY: number, rotation = 0): RegionTransform => ({ x, y, scaleX, scaleY, rotation });

describe('regionContainsWorld - axis-aligned', () => {
   it('rect: half-extents are scaleX/2, scaleY/2 about the center', () => {
      const r = region(RECT, xf(100, 100, 200, 100));
      expect(regionContainsWorld(r, { x: 100, y: 100 })).toBe(true); // center
      expect(regionContainsWorld(r, { x: 199, y: 149 })).toBe(true); // inside (±100, ±50)
      expect(regionContainsWorld(r, { x: 201, y: 100 })).toBe(false); // past the right edge
   });

   it('ellipse excludes its bounding-box corners (inside-shape, not bbox)', () => {
      const r = region(ELLIPSE, xf(0, 0, 200, 100));
      expect(regionContainsWorld(r, { x: 0, y: 0 })).toBe(true); // center
      expect(regionContainsWorld(r, { x: 99, y: 0 })).toBe(true); // just inside the +x semi-axis (100)
      expect(regionContainsWorld(r, { x: 101, y: 0 })).toBe(false); // past it
      // The bbox corner (±100, ±50) is well outside the ellipse - the whole point of a non-rect primitive.
      expect(regionContainsWorld(r, { x: 100, y: 50 })).toBe(false);
      // A rect with the SAME transform DOES contain that corner.
      expect(regionContainsWorld(region(RECT, xf(0, 0, 200, 100)), { x: 100, y: 50 })).toBe(true);
   });
});

describe('regionContainsWorld - rotated + non-uniform (divide-by-scale LAST)', () => {
   it('rect rotated 90deg swaps which world axis each scale governs', () => {
      const r = region(RECT, xf(0, 0, 200, 100, 90));
      // scaleX (200) now spans world Y (±100); scaleY (100) spans world X (±50).
      expect(regionContainsWorld(r, { x: 0, y: 99 })).toBe(true);
      expect(regionContainsWorld(r, { x: 0, y: 101 })).toBe(false);
      expect(regionContainsWorld(r, { x: 49, y: 0 })).toBe(true);
      expect(regionContainsWorld(r, { x: 51, y: 0 })).toBe(false);
   });

   it('ellipse rotated 90deg + non-uniform: a point only correct undo-order accepts', () => {
      // (0,99) is inside the rotated ellipse ONLY if scale is undone AFTER rotation. Dividing before
      // rotating would map it to (~0.99, 0) and reject it - this is the frozen-order regression guard.
      const r = region(ELLIPSE, xf(0, 0, 200, 100, 90));
      expect(regionContainsWorld(r, { x: 0, y: 99 })).toBe(true);
      expect(regionContainsWorld(r, { x: 0, y: 101 })).toBe(false);
      expect(regionContainsWorld(r, { x: 50, y: 0 })).toBe(true); // boundary of the 50-px semi-axis
      expect(regionContainsWorld(r, { x: 51, y: 0 })).toBe(false);
   });

   it('translation offsets the whole test', () => {
      const r = region(ELLIPSE, xf(500, 300, 200, 100, 90));
      expect(regionContainsWorld(r, { x: 500, y: 399 })).toBe(true);
      expect(regionContainsWorld(r, { x: 500, y: 401 })).toBe(false);
   });
});

describe('regionContainsWorld - polygon (even-odd) and path', () => {
   it('polygon: point-in-polygon on the transformed ring', () => {
      // A unit triangle, scaled x100 and translated to (0,0). Even-odd.
      const tri: RegionShape = { kind: 'polygon', points: [{ x: 0, y: -0.5 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 }] };
      const r = region(tri, xf(0, 0, 100, 100));
      expect(regionContainsWorld(r, { x: 0, y: 20 })).toBe(true); // inside the triangle
      expect(regionContainsWorld(r, { x: 45, y: -40 })).toBe(false); // near the top corner, outside
   });

   it('an open path is never a containing area', () => {
      const line: RegionShape = { kind: 'path', points: [{ x: -0.5, y: 0 }, { x: 0.5, y: 0 }], closed: false };
      expect(regionContainsWorld(region(line, xf(0, 0, 100, 100)), { x: 0, y: 0 })).toBe(false);
   });
});

describe('regionCentroidWorld / regionWorldAABB', () => {
   it('parametric centroid is the transform origin', () => {
      expect(regionCentroidWorld(region(RECT, xf(120, 80, 200, 100, 33)))).toEqual({ x: 120, y: 80 });
   });

   it('axis-aligned rect AABB equals its bbox', () => {
      // Center (100,100), half-extents (100,50) -> top-left (0,50), size 200x100.
      const aabb = regionWorldAABB(region(RECT, xf(100, 100, 200, 100)));
      expect(aabb.x).toBeCloseTo(0);
      expect(aabb.y).toBeCloseTo(50);
      expect(aabb.width).toBeCloseTo(200);
      expect(aabb.height).toBeCloseTo(100);
   });

   it('rotated ellipse AABB uses the exact rotated extent', () => {
      // 90deg swap: width from scaleY (100), height from scaleX (200).
      const aabb = regionWorldAABB(region(ELLIPSE, xf(0, 0, 200, 100, 90)));
      expect(aabb.width).toBeCloseTo(100);
      expect(aabb.height).toBeCloseTo(200);
   });
});
