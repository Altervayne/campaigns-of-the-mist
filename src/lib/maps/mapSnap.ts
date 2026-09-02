// -- Type Imports --
import type { MapMeasurement, MapPath } from '@/lib/types/map';

/*
 * Geometric snapping for map drawing: a compass-and-straightedge construction aid. While a gesture is live the
 * working world point snaps to significant points of the node's existing geometry AND to the live-computed
 * crossings of its line segments (rulers + path segments) and circles (compasses), so a construction can build
 * on where two shapes cross. Pure data + geometry, no React; all coordinates are level-0/world (source) pixels.
 *
 * Intersections are computed on the fly as snap targets only - there is no stored "point" primitive. Segment
 * math is bounded to the drawn extents ([0,1] along each segment); a compass contributes a full circle. Each
 * pairwise test yields 0/1/2 points (a tangent is one).
 */

/** A snap target's origin, ranked so exact points win over computed crossings. */
export type SnapKind = 'endpoint' | 'center' | 'vertex' | 'poi' | 'intersection';

/** A world (level-0) point. */
export interface SnapPoint {
   x: number;
   y: number;
}

/** A candidate the cursor can snap to: a world point tagged with what produced it. */
export interface SnapTarget extends SnapPoint {
   kind: SnapKind;
}

/** Near-zero threshold for the geometric degeneracy checks (parallel lines, tangency, containment). */
const GEO_EPS = 1e-9;

/** World distance under which two collected targets count as the same point and collapse to one. */
const DEDUP_EPS = 1e-6;

/**
 * The crossing of two finite segments A(a1->a2) and B(b1->b2) within BOTH their extents, or `null` when they
 * are parallel/collinear or only meet on an extension. One point at most.
 */
export function segmentSegmentIntersection(a1: SnapPoint, a2: SnapPoint, b1: SnapPoint, b2: SnapPoint): SnapPoint | null {
   const d = (a1.x - a2.x) * (b1.y - b2.y) - (a1.y - a2.y) * (b1.x - b2.x);
   if (Math.abs(d) < GEO_EPS) return null; // parallel or collinear
   const t = ((a1.x - b1.x) * (b1.y - b2.y) - (a1.y - b1.y) * (b1.x - b2.x)) / d;
   const u = ((a1.x - b1.x) * (a1.y - a2.y) - (a1.y - b1.y) * (a1.x - a2.x)) / d;
   if (t < -GEO_EPS || t > 1 + GEO_EPS || u < -GEO_EPS || u > 1 + GEO_EPS) return null;
   return { x: a1.x + t * (a2.x - a1.x), y: a1.y + t * (a2.y - a1.y) };
}

/**
 * The crossing(s) of a finite segment (a->b) with a circle (center, radius), within the segment's extent. Zero
 * (miss), one (tangent, or a single entry within the extent), or two points.
 */
export function segmentCircleIntersections(a: SnapPoint, b: SnapPoint, center: SnapPoint, radius: number): SnapPoint[] {
   const dx = b.x - a.x;
   const dy = b.y - a.y;
   const aa = dx * dx + dy * dy;
   if (aa < GEO_EPS) return []; // degenerate segment
   const fx = a.x - center.x;
   const fy = a.y - center.y;
   const bb = 2 * (fx * dx + fy * dy);
   const cc = fx * fx + fy * fy - radius * radius;
   const disc = bb * bb - 4 * aa * cc;
   if (disc < -GEO_EPS) return []; // no real root
   const root = Math.sqrt(Math.max(0, disc));
   const out: SnapPoint[] = [];
   const push = (tt: number) => {
      if (tt >= -GEO_EPS && tt <= 1 + GEO_EPS) out.push({ x: a.x + tt * dx, y: a.y + tt * dy });
   };
   push((-bb - root) / (2 * aa));
   if (root > GEO_EPS) push((-bb + root) / (2 * aa)); // a tangent (root ~ 0) is a single point
   return out;
}

/**
 * The crossing(s) of two circles. Zero (disjoint, one contained in the other, or concentric), one (tangent), or
 * two points.
 */
export function circleCircleIntersections(c1: SnapPoint, r1: number, c2: SnapPoint, r2: number): SnapPoint[] {
   const dx = c2.x - c1.x;
   const dy = c2.y - c1.y;
   const d = Math.hypot(dx, dy);
   if (d < GEO_EPS) return []; // concentric: coincident (infinite) or nested (none)
   if (d > r1 + r2 + GEO_EPS) return []; // too far apart
   if (d < Math.abs(r1 - r2) - GEO_EPS) return []; // one circle inside the other
   const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
   const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
   const mx = c1.x + (a * dx) / d;
   const my = c1.y + (a * dy) / d;
   if (h < GEO_EPS) return [{ x: mx, y: my }]; // tangent
   const ox = (-dy / d) * h;
   const oy = (dx / d) * h;
   return [{ x: mx + ox, y: my + oy }, { x: mx - ox, y: my - oy }];
}

/** The node geometry a target set is gathered from. Any array may be omitted (an empty node). */
export interface SnapInputs {
   /** The node's rulers + compasses. */
   measurements?: MapMeasurement[];
   /** The node's saved routes. */
   paths?: MapPath[];
   /** The node's pin positions (POIs + quick-pins). */
   pins?: SnapPoint[];
   /**
    * A measurement/path id being drawn or edited: its geometry is omitted entirely, so a handle drag never
    * snaps to the very shape it is reshaping (which is mid-change). Other shapes stay valid targets.
    */
   excludeId?: string | null;
}

/**
 * Gathers every snap target from a node's geometry: exact points (ruler endpoints, compass centers, path
 * vertices, pins) plus all pairwise crossings of its segments and circles. Near-coincident targets collapse to
 * one, exact points winning over crossings. O(n^2) over a small n.
 */
export function collectSnapTargets(inputs: SnapInputs): SnapTarget[] {
   const { measurements = [], paths = [], pins = [], excludeId = null } = inputs;
   const exact: SnapTarget[] = [];
   const segments: [SnapPoint, SnapPoint][] = [];
   const circles: { c: SnapPoint; r: number }[] = [];

   for (const measurement of measurements) {
      if (measurement.id === excludeId) continue;
      const [ax, ay, bx, by] = measurement.points;
      if (measurement.kind === 'ruler') {
         exact.push({ x: ax, y: ay, kind: 'endpoint' }, { x: bx, y: by, kind: 'endpoint' });
         segments.push([{ x: ax, y: ay }, { x: bx, y: by }]);
      } else {
         exact.push({ x: ax, y: ay, kind: 'center' });
         const r = Math.hypot(bx - ax, by - ay);
         if (r > GEO_EPS) circles.push({ c: { x: ax, y: ay }, r });
      }
   }

   for (const path of paths) {
      if (path.id === excludeId) continue;
      const count = Math.floor(path.points.length / 2);
      for (let i = 0; i < count; i++) exact.push({ x: path.points[i * 2], y: path.points[i * 2 + 1], kind: 'vertex' });
      for (let i = 0; i < count - 1; i++) {
         segments.push([
            { x: path.points[i * 2], y: path.points[i * 2 + 1] },
            { x: path.points[i * 2 + 2], y: path.points[i * 2 + 3] },
         ]);
      }
   }

   for (const pin of pins) exact.push({ x: pin.x, y: pin.y, kind: 'poi' });

   const crossings: SnapTarget[] = [];
   for (let i = 0; i < segments.length; i++) {
      for (let j = i + 1; j < segments.length; j++) {
         const p = segmentSegmentIntersection(segments[i][0], segments[i][1], segments[j][0], segments[j][1]);
         if (p) crossings.push({ x: p.x, y: p.y, kind: 'intersection' });
      }
   }
   for (const seg of segments) {
      for (const circle of circles) {
         for (const p of segmentCircleIntersections(seg[0], seg[1], circle.c, circle.r)) crossings.push({ x: p.x, y: p.y, kind: 'intersection' });
      }
   }
   for (let i = 0; i < circles.length; i++) {
      for (let j = i + 1; j < circles.length; j++) {
         for (const p of circleCircleIntersections(circles[i].c, circles[i].r, circles[j].c, circles[j].r)) crossings.push({ x: p.x, y: p.y, kind: 'intersection' });
      }
   }

   // Exact points are listed first, so a crossing coincident with one collapses into the exact point.
   return dedupeTargets([...exact, ...crossings]);
}

/** Drops targets near-coincident with an earlier one (the first of a cluster survives). */
function dedupeTargets(targets: SnapTarget[]): SnapTarget[] {
   const out: SnapTarget[] = [];
   for (const target of targets) {
      if (out.some((kept) => Math.abs(kept.x - target.x) <= DEDUP_EPS && Math.abs(kept.y - target.y) <= DEDUP_EPS)) continue;
      out.push(target);
   }
   return out;
}

/**
 * Snaps (x, y) to the nearest target within `thresholdWorld`, or `null` when none is in range. Exact points win
 * over crossings: the nearest exact target in range is returned whenever one exists, otherwise the nearest
 * crossing in range.
 */
export function snapWorldPoint(x: number, y: number, targets: SnapTarget[], thresholdWorld: number): SnapTarget | null {
   const maxD2 = thresholdWorld * thresholdWorld;
   let bestExact: SnapTarget | null = null;
   let bestExactD2 = Infinity;
   let bestCrossing: SnapTarget | null = null;
   let bestCrossingD2 = Infinity;

   for (const target of targets) {
      const d2 = (target.x - x) ** 2 + (target.y - y) ** 2;
      if (d2 > maxD2) continue;
      if (target.kind === 'intersection') {
         if (d2 < bestCrossingD2) {
            bestCrossingD2 = d2;
            bestCrossing = target;
         }
      } else if (d2 < bestExactD2) {
         bestExactD2 = d2;
         bestExact = target;
      }
   }

   return bestExact ?? bestCrossing;
}
