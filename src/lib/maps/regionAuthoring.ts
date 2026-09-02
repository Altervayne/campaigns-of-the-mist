// -- Type Imports --
import type { Vec2 } from '@/lib/geometry/vector';
import type { MapRegionBounds, RegionShape, RegionTransform } from '@/lib/types/map';
import type { RegionKind } from '@/lib/stores/mapStore';

/*
 * Pure authoring math: turns a drawing gesture into a region's {shape, transform} over the FROZEN conventions
 * on `MapRegion`. Box-drawn kinds (rect / ellipse / regularPolygon) store the unit shape and carry the size in
 * the transform's scaleX/scaleY; a freeform polygon stores RAW local-px vertices centered on its own AABB, with
 * a pure-translate transform (scale 1 / rotation 0) that a later gizmo drag folds scale/rotation into without
 * rewriting the points. No React, no DOM.
 */

/**
 * The curve amount a path region's outline resolves at (Catmull-Rom 0..1). Not stored per region - a path region's
 * shape is points + optional manual tangents; every auto (un-tuned) vertex follows this fixed amount, so a fresh
 * path region reads as a smooth closed curve and a hand-tuned vertex overrides only itself.
 */
export const REGION_PATH_SMOOTHNESS = 0.5;

/** Fewest sides a regular polygon may have (a triangle). */
export const MIN_REGULAR_SIDES = 3;
/** Most sides the sides stepper offers (past this the outline reads as a circle). */
export const MAX_REGULAR_SIDES = 12;
/** A fresh regular polygon's side count. */
export const DEFAULT_REGULAR_SIDES = 6;

/** Clamps a side count to [{@link MIN_REGULAR_SIDES}, {@link MAX_REGULAR_SIDES}], rounded to a whole number. */
export function clampRegularSides(sides: number): number {
   return Math.max(MIN_REGULAR_SIDES, Math.min(MAX_REGULAR_SIDES, Math.round(sides)));
}

/**
 * A box-drawn region's {shape, transform} from a level-0 bbox: center -> origin, size -> scaleX/scaleY, rotation
 * 0. The unit shape is what varies (rect / ellipse / a regular polygon of `sides`); a polygon kind never reaches
 * here (it is authored by the freeform gesture), and falls back to a rect.
 */
export function regionShapeFromBounds(kind: RegionKind, bounds: MapRegionBounds, sides: number): { shape: RegionShape; transform: RegionTransform } {
   const shape: RegionShape =
      kind === 'ellipse' ? { kind: 'ellipse' }
      : kind === 'regularPolygon' ? { kind: 'regularPolygon', sides: clampRegularSides(sides) }
      : { kind: 'rect' };
   const transform: RegionTransform = {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
      scaleX: bounds.width,
      scaleY: bounds.height,
      rotation: 0,
   };
   return { shape, transform };
}

/**
 * A freeform polygon's {shape, transform} from world-space vertices, or `null` for a degenerate ring (< 3
 * points). The vertices are stored relative to their AABB center so the transform is a pure translate at scale 1
 * / rotation 0 (the gizmo later carries scale/rotation), and the shape round-trips back to the drawn world
 * points.
 */
export function polygonRegionFromWorldPoints(points: Vec2[]): { shape: RegionShape; transform: RegionTransform } | null {
   if (points.length < 3) return null;
   let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
   for (const point of points) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
   }
   const cx = (minX + maxX) / 2;
   const cy = (minY + maxY) / 2;
   const local = points.map((point) => ({ x: point.x - cx, y: point.y - cy }));
   return { shape: { kind: 'polygon', points: local }, transform: { x: cx, y: cy, scaleX: 1, scaleY: 1, rotation: 0 } };
}

/**
 * A closed-curve (path) region's {shape, transform} from world-space vertices, or `null` for a degenerate ring (< 3
 * points). Mirrors {@link polygonRegionFromWorldPoints} but stores the vertices as {@link MapPath}-style flat local
 * coord pairs (the reused bezier machinery's format), centered on their AABB with a pure-translate transform; the
 * outline auto-smooths via {@link REGION_PATH_SMOOTHNESS} (no manual tangents until the user pulls one).
 */
export function pathRegionFromWorldPoints(points: Vec2[]): { shape: RegionShape; transform: RegionTransform } | null {
   if (points.length < 3) return null;
   let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
   for (const point of points) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
   }
   const cx = (minX + maxX) / 2;
   const cy = (minY + maxY) / 2;
   const flat = points.flatMap((point) => [point.x - cx, point.y - cy]);
   return { shape: { kind: 'path', points: flat }, transform: { x: cx, y: cy, scaleX: 1, scaleY: 1, rotation: 0 } };
}
