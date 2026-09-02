// -- Geometry Imports --
import { pointerAngleDeg, rotateVec, snapAngle, ROTATE_SNAP_DEG, type Vec2 } from '@/lib/geometry/vector';
import { normalizeAngle } from '@/lib/board/boardRotation';

// -- Type Imports --
import type { HandleId } from '@/lib/drawing/strokeHandles';
import type { MapRegion, RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * Pure math for the region transform gizmo (scale + rotate), over the FROZEN conventions on `MapRegion`
 * (transform order T.R.S, scale carries the size for parametric kinds, raw local points for point kinds).
 * The gizmo operates on an ORIENTED BOX in world space - center, half-extents, rotation - so the grab math is
 * kind-agnostic; only {@link regionLocalBox}/{@link regionOrientedBox}/{@link applyBoxToTransform} know how a
 * kind maps to and from its box. rect + ellipse are authored today; polygon/path/regularPolygon resolve
 * through the same box, so a future tool needs no gizmo work. Reuses the shared vector/angle helpers (no
 * re-implemented trig). No React, no DOM.
 */

/** Smallest a region half-extent may shrink to (level-0 px), so a scale drag can't collapse it to zero. */
const MIN_REGION_HALF = 4;

/** Divide guarding a zero denominator (a degenerate axis) to a no-op factor of 1. */
const safeDiv = (n: number, d: number): number => (d === 0 ? 1 : n / d);

/** The 8 scale grips (the rotate knob is handled separately). */
export type ScaleHandleId = Exclude<HandleId, 'rotate'>;

/** A region's manipulator box: center + half-extents in the box's own (rotated) frame, plus its rotation. */
export interface OrientedBox {
   cx: number;
   cy: number;
   halfW: number;
   halfH: number;
   rotation: number;
}

/** Each scale grip's side sign on the x axis: +1 grips the east side, -1 the west, 0 leaves x untouched. */
const X_SIDE: Record<ScaleHandleId, -1 | 0 | 1> = { nw: -1, ne: 1, se: 1, sw: -1, n: 0, s: 0, e: 1, w: -1 };
/** Each scale grip's side sign on the y axis: +1 grips the south side, -1 the north, 0 leaves y untouched. */
const Y_SIDE: Record<ScaleHandleId, -1 | 0 | 1> = { nw: -1, ne: -1, se: 1, sw: 1, n: -1, s: 1, e: 0, w: 0 };

/** Whether a grip drives both axes (a corner) vs one (an edge). */
const isCorner = (handle: ScaleHandleId): boolean => X_SIDE[handle] !== 0 && Y_SIDE[handle] !== 0;

/** A shape's LOCAL box: the center and half-extents of its unit/local geometry, before the transform. */
function regionLocalBox(shape: RegionShape): { cx: number; cy: number; hx: number; hy: number } {
   // Parametric kinds store the unit shape and carry the size in the transform: the unit box is [-0.5, 0.5]^2.
   if (shape.kind === 'rect' || shape.kind === 'ellipse' || shape.kind === 'regularPolygon') {
      return { cx: 0, cy: 0, hx: 0.5, hy: 0.5 };
   }
   // Point kinds store raw local-px vertices; their box is the vertices' AABB (scale rides the transform). A polygon
   // keeps a Vec2[] ring; a path stores flat coord pairs (mirroring MapPath), so read each accordingly.
   let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
   const fold = (x: number, y: number) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
   };
   if (shape.kind === 'polygon') {
      for (const point of shape.points) fold(point.x, point.y);
   } else {
      for (let i = 0; i + 1 < shape.points.length; i += 2) fold(shape.points[i], shape.points[i + 1]);
   }
   if (!Number.isFinite(minX)) return { cx: 0, cy: 0, hx: 0, hy: 0 };
   return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, hx: (maxX - minX) / 2, hy: (maxY - minY) / 2 };
}

/** Maps a LOCAL point out to WORLD space under a transform: scale, then rotate, then translate. */
function localToWorld(t: RegionTransform, local: Vec2): Vec2 {
   const scaled = { x: local.x * t.scaleX, y: local.y * t.scaleY };
   const rotated = rotateVec(scaled, t.rotation);
   return { x: rotated.x + t.x, y: rotated.y + t.y };
}

/** The region's world-space manipulator box (center at the shape's local box center, half-extents from scale). */
export function regionOrientedBox(region: MapRegion): OrientedBox {
   const { shape, transform } = region;
   const local = regionLocalBox(shape);
   const center = localToWorld(transform, { x: local.cx, y: local.cy });
   return {
      cx: center.x,
      cy: center.y,
      halfW: Math.abs(local.hx * transform.scaleX),
      halfH: Math.abs(local.hy * transform.scaleY),
      rotation: transform.rotation,
   };
}

/**
 * Folds a manipulated box back into a region transform, keeping the shape's LOCAL points untouched (point
 * kinds move via the transform, never by rewriting points). Scale is the box's half-extent over the local
 * half-extent; the origin places the local box center back at the box center under the new scale + rotation.
 */
export function applyBoxToTransform(region: MapRegion, box: OrientedBox): RegionTransform {
   const local = regionLocalBox(region.shape);
   const scaleX = safeDiv(box.halfW, local.hx);
   const scaleY = safeDiv(box.halfH, local.hy);
   const rotation = normalizeAngle(box.rotation);
   // origin = boxCenter - R(scale * localCenter): so localToWorld(localCenter) lands on the box center again.
   const offset = rotateVec({ x: local.cx * scaleX, y: local.cy * scaleY }, rotation);
   return { x: box.cx - offset.x, y: box.cy - offset.y, scaleX, scaleY, rotation };
}

/** The world-space anchor of each scale grip on an oriented box (center + rotated half-extent offsets). */
export function scaleHandleAnchorsWorld(box: OrientedBox): Record<ScaleHandleId, Vec2> {
   const anchor = (lx: number, ly: number): Vec2 => {
      const r = rotateVec({ x: lx, y: ly }, box.rotation);
      return { x: box.cx + r.x, y: box.cy + r.y };
   };
   const { halfW: w, halfH: h } = box;
   return {
      nw: anchor(-w, -h),
      ne: anchor(w, -h),
      se: anchor(w, h),
      sw: anchor(-w, h),
      n: anchor(0, -h),
      e: anchor(w, 0),
      s: anchor(0, h),
      w: anchor(-w, 0),
   };
}

/** The box's four world corners (nw, ne, se, sw), for drawing the manipulator outline. */
export function boxCornersWorld(box: OrientedBox): [Vec2, Vec2, Vec2, Vec2] {
   const a = scaleHandleAnchorsWorld(box);
   return [a.nw, a.ne, a.se, a.sw];
}

/** Modifiers live during a gizmo drag: Shift constrains (corner aspect lock / rotate angle snap). */
export interface GizmoDragOpts {
   shiftKey: boolean;
}

/**
 * The box a scale grip drag produces. The world drag delta is folded into the box's LOCAL frame so a grip
 * grows the box along its own axes; the OPPOSITE side stays pinned in world (the pivot is invariant, even when
 * a half-extent floors at the minimum). A corner drives both axes, an edge one; Shift on a corner locks the
 * aspect (both axes take the larger factor).
 */
export function scaleBoxFromHandle(box: OrientedBox, handle: ScaleHandleId, grab: Vec2, cur: Vec2, opts: GizmoDragOpts): OrientedBox {
   const sx = X_SIDE[handle];
   const sy = Y_SIDE[handle];
   const local = rotateVec({ x: cur.x - grab.x, y: cur.y - grab.y }, -box.rotation);

   let halfW = Math.max(MIN_REGION_HALF, box.halfW + (sx * local.x) / 2);
   let halfH = Math.max(MIN_REGION_HALF, box.halfH + (sy * local.y) / 2);

   if (opts.shiftKey && isCorner(handle)) {
      const factor = Math.max(safeDiv(halfW, box.halfW), safeDiv(halfH, box.halfH));
      halfW = box.halfW * factor;
      halfH = box.halfH * factor;
   }

   // Keep the opposite side pinned: the center shifts by the half-extent change along each gripped axis.
   const shift = rotateVec({ x: sx * (halfW - box.halfW), y: sy * (halfH - box.halfH) }, box.rotation);
   return { cx: box.cx + shift.x, cy: box.cy + shift.y, halfW, halfH, rotation: box.rotation };
}

/**
 * The box a rotate-knob drag produces: turns about the box CENTER by the pointer's angular travel, so the
 * center is fixed and only the rotation changes. Shift snaps the resulting angle to 15deg increments.
 */
export function rotateBoxAboutCenter(box: OrientedBox, grab: Vec2, cur: Vec2, opts: GizmoDragOpts): OrientedBox {
   const from = pointerAngleDeg(box.cx, box.cy, grab.x, grab.y);
   const to = pointerAngleDeg(box.cx, box.cy, cur.x, cur.y);
   let rotation = box.rotation + (to - from);
   if (opts.shiftKey) rotation = snapAngle(rotation, ROTATE_SNAP_DEG);
   return { ...box, rotation: normalizeAngle(rotation) };
}
