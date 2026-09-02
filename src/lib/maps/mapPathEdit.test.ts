// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { canRemoveVertex, clearVertexHandle, closedSegmentMidpoints, insertHandle, insertVertexAtSegment, insertVertexAtSegmentClosed, moveVertex, removeHandle, removeVertex, segmentMidpoints, setVertexHandle, vertexAt, vertexCount } from './mapPathEdit';

// -- Type Imports --
import type { MapPathHandle } from '@/lib/types/map';

/*
 * Vertex-edit math on flat pair arrays: move replaces a pair, insert splits a segment (new vertex at segIndex+1),
 * remove holds a two-vertex floor. Every op returns the SAME array reference on a no-op (bad index / floor breach).
 * The handle-alignment companions keep a route's manual-tangent list 1:1 with its vertices across insert/remove
 * and set/clear one vertex's tangent, shedding the list once no manual tangent remains.
 */

/** A manual tangent for a vertex (world offsets); the payload the handle helpers move around. */
const h = (n: number): MapPathHandle => ({ in: [-n, 0], out: [n, 0] });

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

describe('insertHandle', () => {
   it('splices a null (auto) entry at the inserted vertex position (segIndex + 1)', () => {
      expect(insertHandle([h(1), h(2)], 0)).toEqual([h(1), null, h(2)]);
      expect(insertHandle([h(1), h(2), h(3)], 1)).toEqual([h(1), h(2), null, h(3)]);
   });

   it('keeps a manual entry before the insertion point put, even when the list is short', () => {
      // Only v0 is manual; inserting into a later segment must not shift v0.
      expect(insertHandle([h(1)], 2)).toEqual([h(1), null]);
   });

   it('passes an absent list through unchanged (an all-auto route stays all-auto)', () => {
      expect(insertHandle(undefined, 0)).toBeUndefined();
   });
});

describe('removeHandle', () => {
   it('drops the removed vertex entry, keeping the rest aligned', () => {
      expect(removeHandle([h(1), h(2), h(3)], 1)).toEqual([h(1), h(3)]);
   });

   it('returns undefined once no manual tangent remains (sheds the field)', () => {
      expect(removeHandle([null, h(2)], 1)).toBeUndefined();
   });

   it('passes an absent list through unchanged', () => {
      expect(removeHandle(undefined, 0)).toBeUndefined();
   });
});

describe('setVertexHandle', () => {
   it('sets a vertex, growing the list with auto entries up to it', () => {
      expect(setVertexHandle(undefined, 2, h(5))).toEqual([null, null, h(5)]);
      expect(setVertexHandle([h(1)], 0, h(9))).toEqual([h(9)]);
   });
});

describe('clearVertexHandle', () => {
   it('clears a manual vertex back to auto', () => {
      expect(clearVertexHandle([h(1), h(2), h(3)], 1)).toEqual([h(1), null, h(3)]);
   });

   it('returns undefined once no manual tangent remains', () => {
      expect(clearVertexHandle([h(1)], 0)).toBeUndefined();
   });

   it('is a no-op (same reference) for an already-auto or out-of-range vertex', () => {
      const handles = [h(1), null];
      expect(clearVertexHandle(handles, 1)).toBe(handles);
      expect(clearVertexHandle(handles, 9)).toBe(handles);
      expect(clearVertexHandle(undefined, 0)).toBeUndefined();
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

describe('closedSegmentMidpoints', () => {
   it('adds the closing segment (last -> first) midpoint, tagged count - 1', () => {
      // Triangle: the two open segments plus the closing edge from v2 (10,10) back to v0 (0,0).
      expect(closedSegmentMidpoints([0, 0, 10, 0, 10, 10])).toEqual([
         { segIndex: 0, x: 5, y: 0 },
         { segIndex: 1, x: 10, y: 5 },
         { segIndex: 2, x: 5, y: 5 },
      ]);
   });

   it('adds no closing segment below three vertices (no area to close)', () => {
      expect(closedSegmentMidpoints([0, 0, 10, 0])).toEqual([{ segIndex: 0, x: 5, y: 0 }]);
   });
});

describe('insertVertexAtSegmentClosed', () => {
   it('splits an interior segment exactly like the open insert', () => {
      expect(insertVertexAtSegmentClosed([0, 0, 10, 0, 10, 10], 1, 15, 3)).toEqual([0, 0, 10, 0, 15, 3, 10, 10]);
   });

   it('appends after the last vertex on the closing segment (between the last and the first)', () => {
      // Triangle, closing segment segIndex 2 -> the new vertex lands at index 3 (the ring wraps back to v0).
      expect(insertVertexAtSegmentClosed([0, 0, 10, 0, 10, 10], 2, 5, 5)).toEqual([0, 0, 10, 0, 10, 10, 5, 5]);
   });

   it('is a no-op for an out-of-range segment', () => {
      const points = [0, 0, 10, 0, 10, 10];
      expect(insertVertexAtSegmentClosed(points, 3, 5, 5)).toBe(points);
      expect(insertVertexAtSegmentClosed(points, -1, 5, 5)).toBe(points);
   });
});
