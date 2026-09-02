// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { pathD, smoothPath, straightPath } from './mapPathSmooth';

/*
 * The path `d` builders turn a route's flat vertex pairs into an SVG path: straight line segments, or a
 * Catmull-Rom spline (passing through every vertex) converted to cubic beziers at a 0..1 curve amount.
 * Degenerate inputs collapse to a move / straight segment / empty string.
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

describe('pathD', () => {
   it('is straight at smoothness 0, else the curve at that amount', () => {
      const pts = [0, 0, 10, 0, 10, 10];
      expect(pathD(pts, 0)).toBe(straightPath(pts));
      expect(pathD(pts, 0.5)).toBe(smoothPath(pts, 0.5));
      expect(pathD(pts, 1)).toBe(smoothPath(pts, 1));
   });
});
