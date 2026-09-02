// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { closedPathD, closedPolyline, pathD, resolveTangentOffsets, resolveTangentOffsetsClosed, resolveTangentPoints, resolveTangentPointsClosed, smoothPath, straightPath } from './mapPathSmooth';

// -- Type Imports --
import type { MapPathHandle } from '@/lib/types/map';

/*
 * The path `d` builders turn a route's flat vertex pairs into an SVG path: straight line segments, or a
 * Catmull-Rom spline (passing through every vertex) converted to cubic beziers at a 0..1 curve amount.
 * Degenerate inputs collapse to a move / straight segment / empty string. A per-vertex MANUAL tangent
 * overrides the smoothness-derived one for that vertex; an all-auto (handleless) route is byte-identical.
 */

describe('straightPath', () => {
   it('returns empty for no points', () => {
      expect(straightPath([])).toBe('');
   });

   it('moves to a lone point', () => {
      expect(straightPath([3, 4])).toBe('M 3 4');
   });

   it('chains line segments through every vertex', () => {
      expect(straightPath([0, 0, 10, 0, 10, 10])).toBe('M 0 0 L 10 0 L 10 10');
   });

   it('drops a trailing lone coordinate', () => {
      expect(straightPath([0, 0, 10, 10, 5])).toBe('M 0 0 L 10 10');
   });

   it('rounds to two places and normalizes -0', () => {
      expect(straightPath([0.005, -0.004, 1.239, 2.001])).toBe('M 0.01 0 L 1.24 2');
   });
});

describe('smoothPath', () => {
   it('falls back to straight geometry under three points', () => {
      expect(smoothPath([], 0.5)).toBe('');
      expect(smoothPath([3, 4], 0.5)).toBe('M 3 4');
      expect(smoothPath([0, 0, 10, 10], 0.5)).toBe('M 0 0 L 10 10');
   });

   it('is straight geometry at amount 0 (or below)', () => {
      const pts = [0, 0, 10, 0, 10, 10];
      expect(smoothPath(pts, 0)).toBe(straightPath(pts));
      expect(smoothPath(pts, -1)).toBe(straightPath(pts));
   });

   it('fits a cubic bezier per segment through the vertices at the classic tension (amount 0.5)', () => {
      // amount 0.5 -> tangent 1/6 (0.5 * 1/3), the classic uniform Catmull-Rom; ends duplicated.
      expect(smoothPath([0, 0, 10, 0, 10, 10], 0.5)).toBe('M 0 0 C 1.67 0 8.33 -1.67 10 0 C 11.67 1.67 10 8.33 10 10');
   });

   it('curves harder as the amount grows (control points reach further)', () => {
      const pts = [0, 0, 10, 0, 20, 10];
      // The first segment's leading control x is p1.x + (p2.x - p0.x) * amount/3; larger amount -> larger reach.
      const gentle = smoothPath(pts, 0.3);
      const strong = smoothPath(pts, 1);
      const reach = (d: string) => Number(d.split(' C ')[1].split(' ')[0]);
      expect(reach(strong)).toBeGreaterThan(reach(gentle));
   });

   it('passes through every interior vertex (segment endpoints are the vertices)', () => {
      const d = smoothPath([0, 0, 10, 0, 20, 0, 20, 10], 0.5);
      expect(d.startsWith('M 0 0')).toBe(true);
      // Three beziers for four points, each ending on the next vertex.
      expect(d).toContain(' 10 0');
      expect(d).toContain(' 20 0');
      expect(d.endsWith(' 20 10')).toBe(true);
      expect((d.match(/C/g) ?? []).length).toBe(3);
   });
});

describe('smoothPath with manual tangents', () => {
   const auto = [null, null, null] as (MapPathHandle | null)[];

   it('renders identically whether handles are absent or all-auto (null)', () => {
      const pts = [0, 0, 10, 0, 10, 10];
      expect(smoothPath(pts, 0.5, undefined)).toBe(smoothPath(pts, 0.5));
      expect(smoothPath(pts, 0.5, auto)).toBe(smoothPath(pts, 0.5));
   });

   it('overrides a segment with the start vertex out-tangent and the end vertex in-tangent', () => {
      // Two vertices, one segment: manual out on v0, manual in on v1 (world offsets), amount 0 (no auto curve).
      const handles: (MapPathHandle | null)[] = [{ in: [0, 0], out: [4, 0] }, { in: [-4, 0], out: [0, 0] }];
      expect(smoothPath([0, 0, 10, 0], 0, handles)).toBe('M 0 0 C 4 0 6 0 10 0');
   });

   it('bends only the hand-tuned vertex, leaving auto vertices on the smoothness curve', () => {
      const pts = [0, 0, 10, 0, 20, 0];
      const handles: (MapPathHandle | null)[] = [null, { in: [-2, -3], out: [2, 3] }, null];
      const tuned = smoothPath(pts, 0.5, handles);
      // v1's control points come straight from the manual offsets around its anchor (10, 0): in -> (8, -3), out -> (12, 3).
      expect(tuned).toContain(' 8 -3 10 0'); // segment 0 ends at v1 with the manual in-tangent
      expect(tuned).toContain('C 12 3 '); // segment 1 leaves v1 with the manual out-tangent
      // The auto endpoints are unchanged from the all-auto render.
      expect(tuned.startsWith('M 0 0 C 1.67 0')).toBe(true);
   });
});

describe('pathD', () => {
   it('is straight at smoothness 0, else the curve at that amount', () => {
      const pts = [0, 0, 10, 0, 10, 10];
      expect(pathD(pts, 0)).toBe(straightPath(pts));
      expect(pathD(pts, 0.5)).toBe(smoothPath(pts, 0.5));
      expect(pathD(pts, 1)).toBe(smoothPath(pts, 1));
   });

   it('is byte-identical to today for a handleless route (all-auto)', () => {
      const pts = [0, 0, 10, 0, 10, 10];
      expect(pathD(pts, 0, undefined)).toBe(pathD(pts, 0));
      expect(pathD(pts, 0.5, undefined)).toBe(pathD(pts, 0.5));
      expect(pathD(pts, 0.5, [null, null, null])).toBe(pathD(pts, 0.5));
   });

   it('curves even at smoothness 0 when a manual tangent is present', () => {
      const pts = [0, 0, 10, 0];
      const handles: (MapPathHandle | null)[] = [{ in: [0, 0], out: [4, 2] }, null];
      expect(pathD(pts, 0, handles)).toBe(smoothPath(pts, 0, handles));
      expect(pathD(pts, 0, handles)).not.toBe(straightPath(pts));
   });
});

describe('closedPathD', () => {
   it('wraps the last -> first segment and terminates with Z (one cubic per vertex)', () => {
      // A triangle: three vertices -> three closing cubics + Z; the open smoothPath has two and no Z.
      const tri = [0, 0, 10, 0, 5, 10];
      const d = closedPathD(tri, 0.5);
      expect(d.startsWith('M 0 0')).toBe(true);
      expect(d.endsWith(' Z')).toBe(true);
      expect((d.match(/C/g) ?? []).length).toBe(3);
      expect(smoothPath(tri, 0.5).endsWith('Z')).toBe(false); // the open builder is untouched
   });

   it('falls back to a straight ring under three vertices (no area to close)', () => {
      expect(closedPathD([0, 0, 10, 10], 0.5)).toBe(straightPath([0, 0, 10, 10]));
   });

   it('a manual tangent overrides only its vertex on the closed ring', () => {
      const pts = [0, 0, 10, 0, 5, 10];
      const handles = [{ in: [0, 0] as [number, number], out: [3, 0] as [number, number] }, null, null];
      expect(closedPathD(pts, 0.5, handles)).toContain('C 3 0 '); // segment 0 leaves v0 with the manual out-tangent
   });
});

describe('resolveTangentOffsetsClosed / resolveTangentPointsClosed', () => {
   it('resolves the first vertex cyclically (its in-neighbour is the LAST vertex, not itself)', () => {
      // Square ring: v0=(0,0). Cyclic neighbours are v3=(0,10) [prev] and v1=(10,0) [next]; the auto out-tangent
      // heads toward (next - prev) * (amount/3) = ((10,0)-(0,10)) * 1/6.
      const square = [0, 0, 10, 0, 10, 10, 0, 10];
      const { out } = resolveTangentOffsetsClosed(square, 0.5, undefined, 0);
      expect(out.x).toBeCloseTo(10 / 6);
      expect(out.y).toBeCloseTo(-10 / 6);
   });

   it('gives every vertex a resolved in/out control point (a closed ring has no endpoints)', () => {
      const square = [0, 0, 10, 0, 10, 10, 0, 10];
      const points = resolveTangentPointsClosed(square, 0.5);
      expect(points).toHaveLength(4);
      for (const p of points) {
         expect(Number.isFinite(p.in.x)).toBe(true);
         expect(Number.isFinite(p.out.x)).toBe(true);
      }
   });
});

describe('closedPolyline', () => {
   it('flattens to steps-per-segment samples around the ring, staying near the vertices', () => {
      const square = [-50, -50, 50, -50, 50, 50, -50, 50];
      const ring = closedPolyline(square, 0.5, undefined, 8);
      expect(ring).toHaveLength(4 * 8); // four segments, eight samples each
      // Every sample sits within the rounded ring's extent (vertices at ±50, a small outward bulge).
      for (const p of ring) {
         expect(Math.abs(p.x)).toBeLessThan(70);
         expect(Math.abs(p.y)).toBeLessThan(70);
      }
   });

   it('returns the raw points under three vertices', () => {
      expect(closedPolyline([0, 0, 10, 10], 0.5)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 10 }]);
   });
});

describe('resolveTangentOffsets / resolveTangentPoints', () => {
   it('returns the auto-tangent offsets for a null vertex', () => {
      // v1 of a straight three-point run at amount 0.5: neighbours (0,0) and (20,0), tangent 1/6 -> reach 3.333.
      const { in: inc, out } = resolveTangentOffsets([0, 0, 10, 0, 20, 0], 0.5, undefined, 1);
      expect(out.x).toBeCloseTo(20 / 6);
      expect(out.y).toBeCloseTo(0);
      expect(inc.x).toBeCloseTo(-20 / 6);
   });

   it('returns the manual offsets verbatim for a hand-tuned vertex', () => {
      const handles: (MapPathHandle | null)[] = [null, { in: [-5, -1], out: [5, 1] }, null];
      const { in: inc, out } = resolveTangentOffsets([0, 0, 10, 0, 20, 0], 0.5, handles, 1);
      expect(out).toEqual({ x: 5, y: 1 });
      expect(inc).toEqual({ x: -5, y: -1 });
   });

   it('projects offsets to world control points around each anchor', () => {
      const handles: (MapPathHandle | null)[] = [null, { in: [-5, -1], out: [5, 1] }, null];
      const points = resolveTangentPoints([0, 0, 10, 0, 20, 0], 0.5, handles);
      expect(points[1].out).toEqual({ x: 15, y: 1 }); // anchor (10,0) + out (5,1)
      expect(points[1].in).toEqual({ x: 5, y: -1 }); // anchor (10,0) + in (-5,-1)
   });
});
