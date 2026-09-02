// -- Type Imports --
import type { MapPathHandle } from '@/lib/types/map';

/*
 * SVG path `d` builders for a saved route's flat point pairs (`[x0, y0, x1, y1, ...]`, the drawing-layer shape).
 * `straightPath` chains line segments; `smoothPath` fits a curve through the vertices and converts it to cubic
 * beziers (the curve passes through every point). Each vertex's tangent is either derived from the `smoothness`
 * amount (Catmull-Rom, 0 straight .. 1 most rounded) or taken from a MANUAL handle when one is set - a manual
 * tangent overrides the slider for that vertex, so the slider still shapes every untouched one. Coordinates are
 * level-0/world, emitted rounded to keep the string compact; the SVG scales with the world layer.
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

/** True when the handle list carries at least one manual (non-null) tangent. */
function hasManualTangent(handles: (MapPathHandle | null)[] | undefined): boolean {
   return handles ? handles.some((handle) => handle != null) : false;
}

/** Smoothness (0..1) as a tangent scale; clamped to 0 so a manual-only path keeps auto vertices straight. */
function tangentScale(smoothness: number): number {
   return smoothness > 0 ? smoothness * MAX_TANGENT : 0;
}

/**
 * A vertex's auto-tangent OFFSET from its anchor (the Catmull-Rom control reach): `out` heads toward the next
 * vertex, `in` toward the previous, mirrored around the anchor. An OPEN run duplicates the terminal vertex so the
 * reach stays bounded; a CLOSED ring wraps neighbours cyclically (no duplication). `scale` is {@link tangentScale}'s
 * value.
 */
function autoTangent(pts: Point[], index: number, side: 'in' | 'out', scale: number, closed = false): Point {
   const n = pts.length;
   const prev = closed ? pts[(index - 1 + n) % n] : (pts[index - 1] ?? pts[index]);
   const next = closed ? pts[(index + 1) % n] : (pts[index + 1] ?? pts[index]);
   const dx = (next.x - prev.x) * scale;
   const dy = (next.y - prev.y) * scale;
   return side === 'out' ? { x: dx, y: dy } : { x: -dx, y: -dy };
}

/** A vertex's resolved tangent OFFSET: the manual handle when set, else the smoothness-derived auto-tangent. */
function tangentOffset(pts: Point[], handles: (MapPathHandle | null)[] | undefined, index: number, side: 'in' | 'out', scale: number, closed = false): Point {
   const manual = handles?.[index];
   if (manual) {
      const offset = side === 'out' ? manual.out : manual.in;
      return { x: offset[0], y: offset[1] };
   }
   return autoTangent(pts, index, side, scale, closed);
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
 * A curve through the vertices at `amount` strength (Catmull-Rom converted to cubic beziers), with any `handles`
 * overriding the auto-tangent per vertex. Falls back to a straight segment / move / empty when there is nothing to
 * curve: no manual handle and `amount <= 0`, or fewer than three points and no manual handle (a manual handle can
 * still bend a single segment).
 */
export function smoothPath(points: number[], amount: number, handles?: (MapPathHandle | null)[]): string {
   const manual = hasManualTangent(handles);
   if (!(amount > 0) && !manual) return straightPath(points);
   const pts = toPoints(points);
   if (pts.length < 2 || (pts.length < 3 && !manual)) return straightPath(points);
   const scale = tangentScale(amount);
   let d = `M ${r(pts[0].x)} ${r(pts[0].y)}`;
   for (let i = 0; i < pts.length - 1; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const out = tangentOffset(pts, handles, i, 'out', scale);
      const inc = tangentOffset(pts, handles, i + 1, 'in', scale);
      d += ` C ${r(p1.x + out.x)} ${r(p1.y + out.y)} ${r(p2.x + inc.x)} ${r(p2.y + inc.y)} ${r(p2.x)} ${r(p2.y)}`;
   }
   return d;
}

/** The `d` for a route at its smoothness amount (0 = straight), honouring any manual tangents. */
export function pathD(points: number[], smoothness: number, handles?: (MapPathHandle | null)[]): string {
   return smoothness > 0 || hasManualTangent(handles) ? smoothPath(points, smoothness, handles) : straightPath(points);
}

/** A vertex's resolved in/out tangent OFFSETS (world units from the anchor): manual when set, else auto. */
export function resolveTangentOffsets(points: number[], smoothness: number, handles: (MapPathHandle | null)[] | undefined, index: number): { in: Point; out: Point } {
   const pts = toPoints(points);
   const scale = tangentScale(smoothness);
   return { in: tangentOffset(pts, handles, index, 'in', scale), out: tangentOffset(pts, handles, index, 'out', scale) };
}

/** Each vertex's in/out tangent CONTROL POINTS in world coords (anchor + resolved offset), for the on-map arms. */
export function resolveTangentPoints(points: number[], smoothness: number, handles?: (MapPathHandle | null)[]): { in: Point; out: Point }[] {
   const pts = toPoints(points);
   const scale = tangentScale(smoothness);
   return pts.map((p, index) => {
      const inc = tangentOffset(pts, handles, index, 'in', scale);
      const out = tangentOffset(pts, handles, index, 'out', scale);
      return { in: { x: p.x + inc.x, y: p.y + inc.y }, out: { x: p.x + out.x, y: p.y + out.y } };
   });
}

/*
 * CLOSED variants (a region outline is a closed area, not an open route). Same Catmull-Rom-to-bezier fit and manual
 * tangents, but the ring wraps last -> first: the closing segment is emitted and every auto-tangent resolves its
 * neighbours cyclically. The open builders above are untouched.
 */

/** Sample count per segment when flattening a closed bezier to a polygon (hit-test / bounds). */
const CLOSED_FLATTEN_STEPS = 12;

/** A cubic bezier's point at parameter `t` (de Casteljau). */
function cubicAt(p0: Point, c1: Point, c2: Point, p1: Point, t: number): Point {
   const u = 1 - t;
   const a = u * u * u;
   const b = 3 * u * u * t;
   const c = 3 * u * t * t;
   const d = t * t * t;
   return { x: a * p0.x + b * c1.x + c * c2.x + d * p1.x, y: a * p0.y + b * c1.y + c * c2.y + d * p1.y };
}

/**
 * A CLOSED curve through the vertices at `amount` strength with any `handles` overriding the per-vertex tangent,
 * emitted as cubic beziers wrapping the last -> first segment and terminated with `Z`. Falls back to a closed
 * straight ring under three vertices (a region needs an area).
 */
export function closedPathD(points: number[], smoothness: number, handles?: (MapPathHandle | null)[]): string {
   const pts = toPoints(points);
   const n = pts.length;
   if (n < 3) return straightPath(points);
   const scale = tangentScale(smoothness);
   let d = `M ${r(pts[0].x)} ${r(pts[0].y)}`;
   for (let i = 0; i < n; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const out = tangentOffset(pts, handles, i, 'out', scale, true);
      const inc = tangentOffset(pts, handles, (i + 1) % n, 'in', scale, true);
      d += ` C ${r(p1.x + out.x)} ${r(p1.y + out.y)} ${r(p2.x + inc.x)} ${r(p2.y + inc.y)} ${r(p2.x)} ${r(p2.y)}`;
   }
   return `${d} Z`;
}

/** A closed ring's vertex `index` resolved in/out tangent OFFSETS (cyclic neighbours): manual when set, else auto. */
export function resolveTangentOffsetsClosed(points: number[], smoothness: number, handles: (MapPathHandle | null)[] | undefined, index: number): { in: Point; out: Point } {
   const pts = toPoints(points);
   const scale = tangentScale(smoothness);
   return { in: tangentOffset(pts, handles, index, 'in', scale, true), out: tangentOffset(pts, handles, index, 'out', scale, true) };
}

/** Every vertex's in/out tangent CONTROL POINTS (world coords) on a CLOSED ring, for the on-map tangent arms. */
export function resolveTangentPointsClosed(points: number[], smoothness: number, handles?: (MapPathHandle | null)[]): { in: Point; out: Point }[] {
   const pts = toPoints(points);
   const scale = tangentScale(smoothness);
   return pts.map((p, index) => {
      const inc = tangentOffset(pts, handles, index, 'in', scale, true);
      const out = tangentOffset(pts, handles, index, 'out', scale, true);
      return { in: { x: p.x + inc.x, y: p.y + inc.y }, out: { x: p.x + out.x, y: p.y + out.y } };
   });
}

/**
 * Flattens a CLOSED bezier region outline to a polygon ring (world/local coords), sampling each segment so a
 * point-in-polygon hit-test and an AABB see the true curve, not just its control vertices. Under three vertices it
 * returns the raw points. The ring is implicitly closed (the last sample connects back to the first).
 */
export function closedPolyline(points: number[], smoothness: number, handles?: (MapPathHandle | null)[], steps = CLOSED_FLATTEN_STEPS): Point[] {
   const pts = toPoints(points);
   const n = pts.length;
   if (n < 3) return pts;
   const scale = tangentScale(smoothness);
   const ring: Point[] = [];
   for (let i = 0; i < n; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const out = tangentOffset(pts, handles, i, 'out', scale, true);
      const inc = tangentOffset(pts, handles, (i + 1) % n, 'in', scale, true);
      const c1 = { x: p1.x + out.x, y: p1.y + out.y };
      const c2 = { x: p2.x + inc.x, y: p2.y + inc.y };
      // Sample t in [0, 1) so each anchor lands once (the next segment starts at t = 0 on p2).
      for (let s = 0; s < steps; s++) ring.push(cubicAt(p1, c1, c2, p2, s / steps));
   }
   return ring;
}
