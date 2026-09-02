// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { canRemoveVertex, insertVertexAtSegment, moveVertex, removeVertex, segmentMidpoints, vertexAt, vertexCount } from './mapPathEdit';

/*
 * Vertex-edit math on flat pair arrays: move replaces a pair, insert splits a segment (new vertex at segIndex+1),
 * remove holds a two-vertex floor. Every op returns the SAME array reference on a no-op (bad index / floor breach).
 */

describe('vertexCount / vertexAt', () => {
   it('counts pairs and reads a vertex, ignoring a trailing lone coordinate', () => {
      expect(vertexCount([0, 0, 10, 10, 20])).toBe(2);
      expect(vertexAt([0, 0, 10, 20], 1)).toEqual({ x: 10, y: 20 });
      expect(vertexAt([0, 0], 2)).toBeNull();
      expect(vertexAt([0, 0], -1)).toBeNull();
   });
});

describe('moveVertex', () => {
   it('replaces the pair at an index without touching others', () => {
      expect(moveVertex([0, 0, 10, 10, 20, 20], 1, 5, 7)).toEqual([0, 0, 5, 7, 20, 20]);
   });

   it('is a no-op (same reference) for an out-of-range index', () => {
      const points = [0, 0, 10, 10];
      expect(moveVertex(points, 5, 1, 1)).toBe(points);
      expect(moveVertex(points, -1, 1, 1)).toBe(points);
   });
});

describe('insertVertexAtSegment', () => {
   it('inserts into the first segment so the new vertex lands at index 1', () => {
      expect(insertVertexAtSegment([0, 0, 10, 0], 0, 5, 5)).toEqual([0, 0, 5, 5, 10, 0]);
   });

   it('inserts into a middle segment (segIndex 1 -> new vertex at index 2)', () => {
      expect(insertVertexAtSegment([0, 0, 10, 0, 20, 0], 1, 15, 3)).toEqual([0, 0, 10, 0, 15, 3, 20, 0]);
   });

   it('is a no-op for a segment index past the last segment', () => {
      const points = [0, 0, 10, 0]; // one segment: only segIndex 0 is valid
      expect(insertVertexAtSegment(points, 1, 5, 5)).toBe(points);
      expect(insertVertexAtSegment(points, -1, 5, 5)).toBe(points);
   });
});

describe('removeVertex / canRemoveVertex', () => {
   it('removes the pair at an index when above the floor', () => {
      expect(removeVertex([0, 0, 10, 10, 20, 20], 1)).toEqual([0, 0, 20, 20]);
      expect(removeVertex([0, 0, 10, 10, 20, 20], 0)).toEqual([10, 10, 20, 20]);
   });

   it('holds the two-vertex floor: removal at the floor is a no-op (same reference)', () => {
      const points = [0, 0, 10, 10];
      expect(canRemoveVertex(points)).toBe(false);
      expect(removeVertex(points, 0)).toBe(points);
      expect(canRemoveVertex([0, 0, 10, 10, 20, 20])).toBe(true);
   });

   it('is a no-op for an out-of-range index', () => {
      const points = [0, 0, 10, 10, 20, 20];
      expect(removeVertex(points, 9)).toBe(points);
      expect(removeVertex(points, -1)).toBe(points);
   });
});

describe('segmentMidpoints', () => {
   it('yields one midpoint per segment, tagged with the start-vertex index', () => {
      expect(segmentMidpoints([0, 0, 10, 0, 10, 10])).toEqual([
         { segIndex: 0, x: 5, y: 0 },
         { segIndex: 1, x: 10, y: 5 },
      ]);
   });

   it('yields nothing for a single vertex', () => {
      expect(segmentMidpoints([3, 4])).toEqual([]);
   });
});
