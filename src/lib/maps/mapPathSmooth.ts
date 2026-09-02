/*
 * SVG path `d` builders for a saved route's flat point pairs (`[x0, y0, x1, y1, ...]`, the drawing-layer shape).
 * `straightPath` chains line segments; `smoothPath` fits a Catmull-Rom spline through the vertices and converts
 * it to cubic beziers (the curve passes through every point, with tangents from each point's neighbours). The
 * curve's strength is a 0..1 `amount`: 0 is straight, 0.5 is the classic uniform tension, 1 is the most rounded.
 * Coordinates are level-0/world, emitted rounded to keep the string compact; the SVG scales with the world layer.
 */

/** Coordinate precision in the emitted `d` (decimal places). */
const PRECISION = 2;

/** Tangent scale at the max curve amount; `amount * MAX_TANGENT` gives the per-segment control-point reach. */
const MAX_TANGENT = 1 / 3;

/** A point read off a flat pair array. */
interface Point {
   x: number;
   y: number;
}

/** Groups a flat coord array into points, dropping a trailing lone coordinate. */
function toPoints(points: number[]): Point[] {
   const out: Point[] = [];
   for (let i = 0; i + 1 < points.length; i += 2) out.push({ x: points[i], y: points[i + 1] });
   return out;
}

/** Rounds a coordinate to {@link PRECISION} places, normalizing `-0` to `0`. */
function r(n: number): number {
   const rounded = Math.round(n * 10 ** PRECISION) / 10 ** PRECISION;
   return rounded === 0 ? 0 : rounded;
}

/** A straight polyline through the vertices, or `''` for no points. */
export function straightPath(points: number[]): string {
   const pts = toPoints(points);
   if (pts.length === 0) return '';
   let d = `M ${r(pts[0].x)} ${r(pts[0].y)}`;
   for (let i = 1; i < pts.length; i++) d += ` L ${r(pts[i].x)} ${r(pts[i].y)}`;
   return d;
}

/**
 * A curve through the vertices at `amount` strength (Catmull-Rom converted to cubic beziers). `amount <= 0` or
 * fewer than three points has no curve to fit, so it falls back to a straight segment / move / empty.
 */
export function smoothPath(points: number[], amount: number): string {
   if (!(amount > 0)) return straightPath(points);
   const pts = toPoints(points);
   if (pts.length < 3) return straightPath(points);
   const tangent = amount * MAX_TANGENT;
   let d = `M ${r(pts[0].x)} ${r(pts[0].y)}`;
   for (let i = 0; i < pts.length - 1; i++) {
      // The four points around this segment; ends duplicate the terminal vertex so tangents stay bounded.
      const p0 = pts[i - 1] ?? pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] ?? p2;
      const c1x = p1.x + (p2.x - p0.x) * tangent;
      const c1y = p1.y + (p2.y - p0.y) * tangent;
      const c2x = p2.x - (p3.x - p1.x) * tangent;
      const c2y = p2.y - (p3.y - p1.y) * tangent;
      d += ` C ${r(c1x)} ${r(c1y)} ${r(c2x)} ${r(c2y)} ${r(p2.x)} ${r(p2.y)}`;
   }
   return d;
}

/** The `d` for a route at its smoothness amount (0 = straight). */
export function pathD(points: number[], smoothness: number): string {
   return smoothness > 0 ? smoothPath(points, smoothness) : straightPath(points);
}
