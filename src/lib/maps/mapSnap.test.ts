// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import {
   circleCircleIntersections,
   collectSnapTargets,
   segmentCircleIntersections,
   segmentSegmentIntersection,
   snapWorldPoint,
   type SnapTarget,
} from './mapSnap';

// -- Type Imports --
import type { MapMeasurement, MapPath } from '@/lib/types/map';

/*
 * The snapping module: the three intersection primitives (segment x segment, segment x circle, circle x circle)
 * each yield 0/1/2 points bounded to the drawn extents; collectSnapTargets turns a node's shapes into exact
 * points + crossings (deduped); snapWorldPoint returns the nearest target within a threshold, exact over crossing.
 */

/** A ruler from two endpoints. */
function ruler(id: string, ax: number, ay: number, bx: number, by: number): MapMeasurement {
   return { id, kind: 'ruler', points: [ax, ay, bx, by] };
}

/** A compass from a center + edge point (radius = center-to-edge distance). */
function compass(id: string, cx: number, cy: number, ex: number, ey: number): MapMeasurement {
   return { id, kind: 'compass', points: [cx, cy, ex, ey] };
}

/** A path from flat world-coord pairs. */
function path(id: string, points: number[]): MapPath {
   return { id, points, smoothness: 0, lineStyle: 'solid', width: 2 };
}

describe('segmentSegmentIntersection', () => {
   it('finds the crossing of two segments that cross within both extents', () => {
      const p = segmentSegmentIntersection({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 1, y: -1 }, { x: 1, y: 1 });
      expect(p).not.toBeNull();
      expect(p!.x).toBeCloseTo(1);
      expect(p!.y).toBeCloseTo(0);
   });

   it('returns null when the crossing lies beyond a segment extent', () => {
      // The lines cross at (1,0) but the vertical segment stops short at y=-1..-0.5.
      expect(segmentSegmentIntersection({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 1, y: -1 }, { x: 1, y: -0.5 })).toBeNull();
   });

   it('returns null for parallel and for collinear segments', () => {
      expect(segmentSegmentIntersection({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 })).toBeNull();
      expect(segmentSegmentIntersection({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 5, y: 0 })).toBeNull();
   });

   it('catches a crossing exactly at a shared endpoint', () => {
      const p = segmentSegmentIntersection({ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 2 }, { x: 4, y: 0 });
      expect(p).not.toBeNull();
      expect(p!.x).toBeCloseTo(2);
      expect(p!.y).toBeCloseTo(2);
   });
});

describe('segmentCircleIntersections', () => {
   it('finds two crossings for a chord through the circle', () => {
      // Horizontal segment across a unit circle at the origin: crosses at x = -1 and x = 1.
      const pts = segmentCircleIntersections({ x: -2, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 0 }, 1);
      expect(pts).toHaveLength(2);
      const xs = pts.map((p) => p.x).sort((a, b) => a - b);
      expect(xs[0]).toBeCloseTo(-1);
      expect(xs[1]).toBeCloseTo(1);
      expect(pts.every((p) => Math.abs(p.y) < 1e-9)).toBe(true);
   });

   it('finds one crossing for a tangent segment', () => {
      // Segment grazing the top of a unit circle at (0, 1).
      const pts = segmentCircleIntersections({ x: -2, y: 1 }, { x: 2, y: 1 }, { x: 0, y: 0 }, 1);
      expect(pts).toHaveLength(1);
      expect(pts[0].x).toBeCloseTo(0);
      expect(pts[0].y).toBeCloseTo(1);
   });

   it('finds one crossing when only one root lies within the segment extent', () => {
      // Segment from the center outward crosses the circle once, at x = 1.
      const pts = segmentCircleIntersections({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 0 }, 1);
      expect(pts).toHaveLength(1);
      expect(pts[0].x).toBeCloseTo(1);
   });

   it('returns none when the segment misses the circle', () => {
      expect(segmentCircleIntersections({ x: -2, y: 3 }, { x: 2, y: 3 }, { x: 0, y: 0 }, 1)).toHaveLength(0);
   });

   it('returns none for a segment whose line would cross but whose extent falls short', () => {
      // The line x-axis would cross the circle, but the segment sits entirely left of it.
      expect(segmentCircleIntersections({ x: -5, y: 0 }, { x: -3, y: 0 }, { x: 0, y: 0 }, 1)).toHaveLength(0);
   });
});

describe('circleCircleIntersections', () => {
   it('finds two crossings for two overlapping circles', () => {
      const pts = circleCircleIntersections({ x: 0, y: 0 }, 5, { x: 8, y: 0 }, 5);
      expect(pts).toHaveLength(2);
      expect(pts.every((p) => Math.abs(p.x - 4) < 1e-9)).toBe(true);
      const ys = pts.map((p) => p.y).sort((a, b) => a - b);
      expect(ys[0]).toBeCloseTo(-3);
      expect(ys[1]).toBeCloseTo(3);
   });

   it('finds one crossing for externally tangent circles', () => {
      const pts = circleCircleIntersections({ x: 0, y: 0 }, 1, { x: 2, y: 0 }, 1);
      expect(pts).toHaveLength(1);
      expect(pts[0].x).toBeCloseTo(1);
      expect(pts[0].y).toBeCloseTo(0);
   });

   it('finds one crossing for internally tangent circles', () => {
      const pts = circleCircleIntersections({ x: 0, y: 0 }, 3, { x: 2, y: 0 }, 1);
      expect(pts).toHaveLength(1);
      expect(pts[0].x).toBeCloseTo(3);
      expect(pts[0].y).toBeCloseTo(0);
   });

   it('returns none for disjoint, nested, and concentric circles', () => {
      expect(circleCircleIntersections({ x: 0, y: 0 }, 1, { x: 10, y: 0 }, 1)).toHaveLength(0); // disjoint
      expect(circleCircleIntersections({ x: 0, y: 0 }, 5, { x: 1, y: 0 }, 1)).toHaveLength(0); // nested
      expect(circleCircleIntersections({ x: 0, y: 0 }, 2, { x: 0, y: 0 }, 1)).toHaveLength(0); // concentric
   });
});

describe('collectSnapTargets', () => {
   it('gathers exact points from every shape kind', () => {
      const targets = collectSnapTargets({
         measurements: [ruler('r', 0, 0, 10, 0), compass('c', 50, 50, 60, 50)],
         paths: [path('p', [100, 100, 200, 100, 200, 200])],
         pins: [{ x: 300, y: 300 }],
      });
      // Two ruler endpoints, one compass center, three path vertices, one pin = seven exact points.
      const exact = targets.filter((tgt) => tgt.kind !== 'intersection');
      expect(exact).toHaveLength(7);
      expect(exact.filter((tgt) => tgt.kind === 'endpoint')).toHaveLength(2);
      expect(exact.filter((tgt) => tgt.kind === 'center')).toHaveLength(1);
      expect(exact.filter((tgt) => tgt.kind === 'vertex')).toHaveLength(3);
      expect(exact.filter((tgt) => tgt.kind === 'poi')).toHaveLength(1);
   });

   it('computes segment x segment crossings among the node shapes', () => {
      const targets = collectSnapTargets({
         measurements: [ruler('a', 0, 5, 10, 5), ruler('b', 5, 0, 5, 10)],
      });
      const crossing = targets.find((tgt) => tgt.kind === 'intersection');
      expect(crossing).toBeDefined();
      expect(crossing!.x).toBeCloseTo(5);
      expect(crossing!.y).toBeCloseTo(5);
   });

   it('computes circle x circle crossings among compasses', () => {
      const targets = collectSnapTargets({
         measurements: [compass('a', 0, 0, 5, 0), compass('b', 8, 0, 13, 0)],
      });
      const crossings = targets.filter((tgt) => tgt.kind === 'intersection');
      expect(crossings).toHaveLength(2);
      expect(crossings.every((c) => Math.abs(c.x - 4) < 1e-6)).toBe(true);
   });

   it('excludes a shape by id so a reshaping handle never snaps to its own geometry', () => {
      const shared = collectSnapTargets({ measurements: [ruler('a', 0, 5, 10, 5), ruler('b', 5, 0, 5, 10)] });
      expect(shared.some((tgt) => tgt.kind === 'intersection')).toBe(true);
      // Dropping ruler 'b' removes both its endpoints and the crossing it formed with 'a'.
      const excluded = collectSnapTargets({ measurements: [ruler('a', 0, 5, 10, 5), ruler('b', 5, 0, 5, 10)], excludeId: 'b' });
      expect(excluded.some((tgt) => tgt.kind === 'intersection')).toBe(false);
      expect(excluded.filter((tgt) => tgt.kind === 'endpoint')).toHaveLength(2); // only ruler 'a' remains
   });

   it('collapses near-coincident targets, keeping the exact point over a crossing', () => {
      // Two rulers cross exactly at (5,5); a pin also sits at (5,5). The crossing dedupes into an exact point.
      const targets = collectSnapTargets({
         measurements: [ruler('a', 0, 5, 10, 5), ruler('b', 5, 0, 5, 10)],
         pins: [{ x: 5, y: 5 }],
      });
      const atCrossing = targets.filter((tgt) => Math.abs(tgt.x - 5) < 1e-6 && Math.abs(tgt.y - 5) < 1e-6);
      expect(atCrossing).toHaveLength(1);
      expect(atCrossing[0].kind).not.toBe('intersection');
   });

   it('omits a zero-radius compass from the circle set', () => {
      const targets = collectSnapTargets({ measurements: [compass('a', 10, 10, 10, 10), compass('b', 0, 0, 5, 0)] });
      // Only the centers survive as exact points; no circle x circle crossing is possible with one real circle.
      expect(targets.filter((tgt) => tgt.kind === 'intersection')).toHaveLength(0);
      expect(targets.filter((tgt) => tgt.kind === 'center')).toHaveLength(2);
   });
});

describe('snapWorldPoint', () => {
   const targets: SnapTarget[] = [
      { x: 0, y: 0, kind: 'vertex' },
      { x: 100, y: 0, kind: 'endpoint' },
      { x: 50, y: 50, kind: 'intersection' },
   ];

   it('snaps to the nearest target within the threshold', () => {
      const result = snapWorldPoint(3, 4, targets, 10);
      expect(result).not.toBeNull();
      expect(result!.x).toBe(0);
      expect(result!.y).toBe(0);
   });

   it('returns null when no target is within the threshold', () => {
      expect(snapWorldPoint(500, 500, targets, 10)).toBeNull();
   });

   it('prefers an exact point over a crossing when both are within range', () => {
      // The crossing at (50,50) is nearer, but the exact endpoint at (100,0) is also in range and wins.
      const near: SnapTarget[] = [
         { x: 52, y: 52, kind: 'intersection' },
         { x: 47, y: 47, kind: 'vertex' },
      ];
      const result = snapWorldPoint(50, 50, near, 10);
      expect(result!.kind).toBe('vertex');
   });

   it('falls back to a crossing when no exact point is in range', () => {
      const result = snapWorldPoint(50, 50, targets, 10);
      expect(result!.kind).toBe('intersection');
   });
});
