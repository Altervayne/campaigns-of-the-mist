// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import {
   DEFAULT_REGULAR_SIDES,
   MAX_REGULAR_SIDES,
   MIN_REGULAR_SIDES,
   clampRegularSides,
   pathRegionFromWorldPoints,
   polygonRegionFromWorldPoints,
   regionShapeFromBounds,
} from './regionAuthoring';
import { regionContainsWorld, regionWorldAABB, regularPolygonVertices } from './regionGeometry';
import { insertVertexAtSegmentClosed, moveVertex, removeVertex, vertexCount } from './mapPathEdit';

// -- Type Imports --
import type { MapRegion, RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * The pure authoring + hit-test math for the custom region shapes. The cursor wiring (the draw hooks) is verified
 * by hand; these lock the unit regular-polygon vertices, the shape/transform a gesture produces, and that a
 * polygon / regular polygon hit-tests correctly through its transform (scaled + rotated included).
 */

function region(shape: RegionShape, transform: RegionTransform): MapRegion {
   return { id: 'r', parentMapId: 'p', target: { kind: 'owned', childMapId: 'c' }, shape, transform, label: '', createdAt: 0, updatedAt: 0 };
}
const xf = (x: number, y: number, scaleX: number, scaleY: number, rotation = 0): RegionTransform => ({ x, y, scaleX, scaleY, rotation });

describe('regularPolygonVertices', () => {
   it('generates exactly `sides` vertices', () => {
      expect(regularPolygonVertices(3)).toHaveLength(3);
      expect(regularPolygonVertices(6)).toHaveLength(6);
      expect(regularPolygonVertices(12)).toHaveLength(12);
   });

   it('places every vertex on the unit circumradius 0.5', () => {
      for (const sides of [3, 5, 6, 8]) {
         for (const v of regularPolygonVertices(sides)) {
            expect(Math.hypot(v.x, v.y)).toBeCloseTo(0.5);
         }
      }
   });

   it('starts the first vertex straight up (-90deg, y-down)', () => {
      const [first] = regularPolygonVertices(6);
      expect(first.x).toBeCloseTo(0);
      expect(first.y).toBeCloseTo(-0.5);
   });

   it('spaces a square 4-gon into a diamond of axis vertices', () => {
      const v = regularPolygonVertices(4);
      expect(v[0]).toMatchObject({ x: expect.closeTo(0), y: expect.closeTo(-0.5) });
      expect(v[1]).toMatchObject({ x: expect.closeTo(0.5), y: expect.closeTo(0) });
      expect(v[2]).toMatchObject({ x: expect.closeTo(0), y: expect.closeTo(0.5) });
      expect(v[3]).toMatchObject({ x: expect.closeTo(-0.5), y: expect.closeTo(0) });
   });
});

describe('clampRegularSides', () => {
   it('clamps to [MIN, MAX] and rounds', () => {
      expect(clampRegularSides(2)).toBe(MIN_REGULAR_SIDES);
      expect(clampRegularSides(99)).toBe(MAX_REGULAR_SIDES);
      expect(clampRegularSides(5.6)).toBe(6);
      expect(DEFAULT_REGULAR_SIDES).toBeGreaterThanOrEqual(MIN_REGULAR_SIDES);
      expect(DEFAULT_REGULAR_SIDES).toBeLessThanOrEqual(MAX_REGULAR_SIDES);
   });
});

describe('regionShapeFromBounds', () => {
   const bounds = { x: 10, y: 20, width: 200, height: 100 };

   it('centers the transform on the bbox and carries its size in the scale', () => {
      const { shape, transform } = regionShapeFromBounds('rect', bounds, 6);
      expect(shape).toEqual({ kind: 'rect' });
      expect(transform).toEqual({ x: 110, y: 70, scaleX: 200, scaleY: 100, rotation: 0 });
   });

   it('builds an ellipse from the same box', () => {
      expect(regionShapeFromBounds('ellipse', bounds, 6).shape).toEqual({ kind: 'ellipse' });
   });

   it('builds a regular polygon with the clamped side count', () => {
      expect(regionShapeFromBounds('regularPolygon', bounds, 8).shape).toEqual({ kind: 'regularPolygon', sides: 8 });
      expect(regionShapeFromBounds('regularPolygon', bounds, 99).shape).toEqual({ kind: 'regularPolygon', sides: MAX_REGULAR_SIDES });
   });

   it('falls back to a rect for the freeform kind (authored by the click gesture, not a box)', () => {
      expect(regionShapeFromBounds('polygon', bounds, 6).shape).toEqual({ kind: 'rect' });
   });
});

describe('polygonRegionFromWorldPoints', () => {
   it('rejects a degenerate ring (< 3 vertices)', () => {
      expect(polygonRegionFromWorldPoints([])).toBeNull();
      expect(polygonRegionFromWorldPoints([{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBeNull();
   });

   it('normalizes to raw local vertices around the AABB center with a pure-translate transform', () => {
      const built = polygonRegionFromWorldPoints([{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }, { x: 100, y: 300 }]);
      expect(built).not.toBeNull();
      expect(built!.transform).toEqual({ x: 200, y: 200, scaleX: 1, scaleY: 1, rotation: 0 });
      expect(built!.shape).toEqual({
         kind: 'polygon',
         points: [{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 100, y: 100 }, { x: -100, y: 100 }],
      });
   });

   it('round-trips: the drawn interior world point stays inside the built region', () => {
      const built = polygonRegionFromWorldPoints([{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 200, y: 260 }])!;
      const region_ = region(built.shape, built.transform);
      expect(regionContainsWorld(region_, { x: 200, y: 150 })).toBe(true);
      expect(regionContainsWorld(region_, { x: 100, y: 260 })).toBe(false);
   });
});

describe('pathRegionFromWorldPoints', () => {
   it('rejects a degenerate ring (< 3 vertices)', () => {
      expect(pathRegionFromWorldPoints([])).toBeNull();
      expect(pathRegionFromWorldPoints([{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBeNull();
   });

   it('normalizes to flat local coord pairs around the AABB center with a pure-translate transform', () => {
      const built = pathRegionFromWorldPoints([{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }, { x: 100, y: 300 }]);
      expect(built).not.toBeNull();
      expect(built!.transform).toEqual({ x: 200, y: 200, scaleX: 1, scaleY: 1, rotation: 0 });
      expect(built!.shape).toEqual({ kind: 'path', points: [-100, -100, 100, -100, 100, 100, -100, 100] });
   });

   it('round-trips: the drawn interior world point stays inside the built (curved) region', () => {
      const built = pathRegionFromWorldPoints([{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }, { x: 100, y: 300 }])!;
      const region_ = region(built.shape, built.transform);
      expect(regionContainsWorld(region_, { x: 200, y: 200 })).toBe(true); // center
      expect(regionContainsWorld(region_, { x: 500, y: 200 })).toBe(false); // far outside
   });
});

describe('path region shape-edit round-trip (reused pure math)', () => {
   it('insert then remove returns to the original vertex count, staying a valid area', () => {
      const built = pathRegionFromWorldPoints([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }])!;
      const shape = built.shape as Extract<RegionShape, { kind: 'path' }>;
      const start = vertexCount(shape.points);
      const inserted = insertVertexAtSegmentClosed(shape.points, start - 1, 5, 5); // on the closing segment
      expect(vertexCount(inserted)).toBe(start + 1);
      const removed = removeVertex(inserted, start); // drop the appended vertex again
      expect(vertexCount(removed)).toBe(start);
   });

   it('moving a vertex reshapes the outline (dragging a corner out grows the world bounds)', () => {
      const built = pathRegionFromWorldPoints([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: 0, y: 200 }])!;
      const shape = built.shape as Extract<RegionShape, { kind: 'path' }>;
      const beforeAabb = regionWorldAABB(region(shape, built.transform));
      // Pull local vertex 2 (world corner (200, 200)) far out; the flattened outline - and its bounds - follow.
      const movedPoints = moveVertex(shape.points, 2, 300, 300);
      const afterAabb = regionWorldAABB(region({ kind: 'path', points: movedPoints }, built.transform));
      expect(afterAabb.width).toBeGreaterThan(beforeAabb.width);
      expect(afterAabb.height).toBeGreaterThan(beforeAabb.height);
   });
});

describe('regionContainsWorld - polygon through its transform', () => {
   // A 100x100 square polygon centered at the local origin, placed at world (200, 200).
   const square: RegionShape = { kind: 'polygon', points: [{ x: -50, y: -50 }, { x: 50, y: -50 }, { x: 50, y: 50 }, { x: -50, y: 50 }] };

   it('contains an interior point and excludes an exterior point', () => {
      const r = region(square, xf(200, 200, 1, 1));
      expect(regionContainsWorld(r, { x: 200, y: 200 })).toBe(true);
      expect(regionContainsWorld(r, { x: 240, y: 200 })).toBe(true);
      expect(regionContainsWorld(r, { x: 260, y: 200 })).toBe(false);
   });

   it('scales the containment region with scaleX/scaleY', () => {
      const r = region(square, xf(200, 200, 2, 2));
      expect(regionContainsWorld(r, { x: 280, y: 200 })).toBe(true); // local x 40, inside the 100-half
      expect(regionContainsWorld(r, { x: 320, y: 200 })).toBe(false); // local x 60, past it
   });

   it('rotates the containment region', () => {
      // A tall rectangle (width 40, height 120); rotating 90deg lays its long axis along world x.
      const tall: RegionShape = { kind: 'polygon', points: [{ x: -20, y: -60 }, { x: 20, y: -60 }, { x: 20, y: 60 }, { x: -20, y: 60 }] };
      expect(regionContainsWorld(region(tall, xf(200, 200, 1, 1, 0)), { x: 230, y: 200 })).toBe(false);
      expect(regionContainsWorld(region(tall, xf(200, 200, 1, 1, 90)), { x: 230, y: 200 })).toBe(true);
   });
});

describe('regionContainsWorld - regularPolygon through its transform', () => {
   it('hit-tests a scaled diamond (4-gon) by its unit vertices', () => {
      const r = region({ kind: 'regularPolygon', sides: 4 }, xf(0, 0, 100, 100));
      expect(regionContainsWorld(r, { x: 0, y: 0 })).toBe(true);
      expect(regionContainsWorld(r, { x: 10, y: 0 })).toBe(true); // local 0.1, inside |x|+|y| <= 0.5
      expect(regionContainsWorld(r, { x: 60, y: 0 })).toBe(false); // local 0.6, past the vertex
   });

   it('contains the center of a hexagon and excludes a far point', () => {
      const r = region({ kind: 'regularPolygon', sides: 6 }, xf(500, 500, 80, 80, 30));
      expect(regionContainsWorld(r, { x: 500, y: 500 })).toBe(true);
      expect(regionContainsWorld(r, { x: 600, y: 600 })).toBe(false);
   });
});
