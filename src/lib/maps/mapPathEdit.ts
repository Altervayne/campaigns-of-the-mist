// -- Type Imports --
import type { MapPathHandle } from '@/lib/types/map';

/*
 * Per-vertex edit math for a saved route's flat point pairs (`[x0, y0, x1, y1, ...]`). Pure, no React: move a
 * vertex, insert one at a segment midpoint (splitting it), or remove one - never dropping below two vertices, so
 * a route always has a segment. Every operation returns a fresh array on a real change and the SAME reference on
 * a no-op (an out-of-range index, or a removal that would breach the floor), so a caller can detect "nothing
 * changed" by identity. Coordinates are level-0/world, untouched otherwise.
 *
 * A route's optional `handles` (manual bezier tangents) align 1:1 with its vertices, so the insert/remove ops
 * have companions here that keep the handle list aligned: an inserted vertex is auto (null), a removed vertex
 * drops its entry. Moving a vertex leaves handles alone - offsets are relative to the anchor, so they travel with
 * it. A vertex's own handle is set/cleared through {@link setVertexHandle}/{@link clearVertexHandle}.
 */

/** A route's manual-tangent list: one entry per vertex, `null` where that vertex is auto. */
type HandleList = (MapPathHandle | null)[];

/** A route always keeps at least this many vertices (one segment); a removal below it is a no-op. */
export const MIN_PATH_VERTICES = 2;

/** The number of vertices in a flat pair array (a trailing lone coordinate is ignored). */
export function vertexCount(points: number[]): number {
   return Math.floor(points.length / 2);
}

/** The vertex at `index` in world coords, or `null` when out of range. */
export function vertexAt(points: number[], index: number): { x: number; y: number } | null {
   if (index < 0 || index >= vertexCount(points)) return null;
   return { x: points[index * 2], y: points[index * 2 + 1] };
}

/** Replaces the vertex at `index` with (x, y). Returns the input unchanged when `index` is out of range. */
export function moveVertex(points: number[], index: number, x: number, y: number): number[] {
   if (index < 0 || index >= vertexCount(points)) return points;
   const next = points.slice();
   next[index * 2] = x;
   next[index * 2 + 1] = y;
   return next;
}

/**
 * Inserts a vertex (x, y) into the segment from vertex `segIndex` to `segIndex + 1`, so the new vertex lands at
 * index `segIndex + 1`. Returns the input unchanged when `segIndex` names no segment (0 .. count - 2).
 */
export function insertVertexAtSegment(points: number[], segIndex: number, x: number, y: number): number[] {
   if (segIndex < 0 || segIndex >= vertexCount(points) - 1) return points;
   const next = points.slice();
   next.splice(segIndex * 2 + 2, 0, x, y);
   return next;
}

/** True while the route can spare a vertex (staying at or above {@link MIN_PATH_VERTICES}). */
export function canRemoveVertex(points: number[]): boolean {
   return vertexCount(points) > MIN_PATH_VERTICES;
}

/**
 * Removes the vertex at `index`. Returns the input unchanged when `index` is out of range or the route is
 * already at the floor (removal would leave fewer than {@link MIN_PATH_VERTICES}).
 */
export function removeVertex(points: number[], index: number): number[] {
   if (index < 0 || index >= vertexCount(points) || !canRemoveVertex(points)) return points;
   const next = points.slice();
   next.splice(index * 2, 2);
   return next;
}

/**
 * Aligns a handle list to a vertex inserted into segment `segIndex` (the new vertex lands at `segIndex + 1` and is
 * auto). Returns the input unchanged when there is no handle list (an all-auto route stays all-auto). A splice past
 * the (possibly short) list's end is a no-op for the trailing-auto vertices, so alignment holds at any length.
 */
export function insertHandle(handles: HandleList | undefined, segIndex: number): HandleList | undefined {
   if (!handles) return handles;
   const next = handles.slice();
   next.splice(segIndex + 1, 0, null);
   return next;
}

/**
 * Aligns a handle list to a removed vertex at `index` (drop its entry). Returns the input unchanged when there is
 * no handle list, and `undefined` once no manual tangent remains (so the route sheds the field).
 */
export function removeHandle(handles: HandleList | undefined, index: number): HandleList | undefined {
   if (!handles) return handles;
   const next = handles.slice();
   next.splice(index, 1);
   return next.some((handle) => handle != null) ? next : undefined;
}

/** Sets vertex `index`'s manual tangent, growing the list with auto (null) entries up to it. Returns a fresh list. */
export function setVertexHandle(handles: HandleList | undefined, index: number, handle: MapPathHandle): HandleList {
   const next = handles ? handles.slice() : [];
   while (next.length <= index) next.push(null);
   next[index] = handle;
   return next;
}

/**
 * Clears vertex `index` back to auto. Returns the input unchanged (same reference) when that vertex is already auto,
 * and `undefined` once no manual tangent remains (so the route sheds the field).
 */
export function clearVertexHandle(handles: HandleList | undefined, index: number): HandleList | undefined {
   if (!handles || index < 0 || index >= handles.length || handles[index] == null) return handles;
   const next = handles.slice();
   next[index] = null;
   return next.some((handle) => handle != null) ? next : undefined;
}

/** The straight midpoint of each segment (world coords), tagged with the segment's start-vertex index. */
export function segmentMidpoints(points: number[]): { segIndex: number; x: number; y: number }[] {
   const count = vertexCount(points);
   const out: { segIndex: number; x: number; y: number }[] = [];
   for (let i = 0; i < count - 1; i++) {
      out.push({ segIndex: i, x: (points[i * 2] + points[i * 2 + 2]) / 2, y: (points[i * 2 + 1] + points[i * 2 + 3]) / 2 });
   }
   return out;
}

/*
 * CLOSED-ring companions for a region-path outline (the last vertex joins back to the first). The straight per-vertex
 * math above is shape-agnostic and reused as-is; these only add the wrap-around closing segment so an insert can land
 * on it and its midpoint gets an affordance.
 */

/** Segment midpoints of a CLOSED ring: the open segments plus the closing one (last -> first), tagged `count - 1`. */
export function closedSegmentMidpoints(points: number[]): { segIndex: number; x: number; y: number }[] {
   const count = vertexCount(points);
   const out = segmentMidpoints(points);
   if (count >= 3) {
      out.push({ segIndex: count - 1, x: (points[(count - 1) * 2] + points[0]) / 2, y: (points[(count - 1) * 2 + 1] + points[1]) / 2 });
   }
   return out;
}

/**
 * Inserts a vertex into a CLOSED ring's segment `segIndex` (0 .. count - 1). Interior segments split like
 * {@link insertVertexAtSegment}; the closing segment (`count - 1`) appends the new vertex after the last, between it
 * and the first. Returns the input unchanged for an out-of-range segment.
 */
export function insertVertexAtSegmentClosed(points: number[], segIndex: number, x: number, y: number): number[] {
   const count = vertexCount(points);
   if (segIndex < 0 || segIndex >= count) return points;
   if (segIndex < count - 1) return insertVertexAtSegment(points, segIndex, x, y);
   const next = points.slice();
   next.push(x, y); // closing segment: land after the last vertex (index `count`)
   return next;
}
