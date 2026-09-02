/*
 * Per-vertex edit math for a saved route's flat point pairs (`[x0, y0, x1, y1, ...]`). Pure, no React: move a
 * vertex, insert one at a segment midpoint (splitting it), or remove one - never dropping below two vertices, so
 * a route always has a segment. Every operation returns a fresh array on a real change and the SAME reference on
 * a no-op (an out-of-range index, or a removal that would breach the floor), so a caller can detect "nothing
 * changed" by identity. Coordinates are level-0/world, untouched otherwise.
 */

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

/** The straight midpoint of each segment (world coords), tagged with the segment's start-vertex index. */
export function segmentMidpoints(points: number[]): { segIndex: number; x: number; y: number }[] {
   const count = vertexCount(points);
   const out: { segIndex: number; x: number; y: number }[] = [];
   for (let i = 0; i < count - 1; i++) {
      out.push({ segIndex: i, x: (points[i * 2] + points[i * 2 + 2]) / 2, y: (points[i * 2 + 1] + points[i * 2 + 3]) / 2 });
   }
   return out;
}
