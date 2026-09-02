// -- Geometry Imports --
import { rotateVec, type Vec2 } from '@/lib/geometry/vector';
import { closedPolyline } from '@/lib/maps/mapPathSmooth';
import { REGION_PATH_SMOOTHNESS } from '@/lib/maps/regionAuthoring';

// -- Type Imports --
import type { MapRegion, MapRegionBounds, RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * Pure geometry for region shapes, over the FROZEN conventions documented on `MapRegion` (unit rect
 * [-0.5,0.5]^2, unit ellipse r=0.5, regularPolygon circumradius 0.5 first vertex -90deg, transform order
 * T.R.S). Shared vector math (`rotateVec`) is reused, not re-implemented. All helpers are shape-generic:
 * rect + ellipse are authored today, but polygon/path/regularPolygon resolve correctly so a future tool
 * needs no geometry work. No React, no DOM.
 */

/** Maps a WORLD point into a region's local/unit space by undoing the transform: T, then R, then S LAST. */
export function regionWorldToLocal(t: RegionTransform, world: Vec2): Vec2 {
   // Undo translate, then undo rotate, then undo scale (the divide-by-scale must come LAST).
   const translated = { x: world.x - t.x, y: world.y - t.y };
   const unrotated = rotateVec(translated, -t.rotation);
   return { x: unrotated.x / t.scaleX, y: unrotated.y / t.scaleY };
}

/** Maps a LOCAL/unit point out to WORLD space: scale, then rotate, then translate. */
export function regionLocalToWorld(t: RegionTransform, local: Vec2): Vec2 {
   const scaled = { x: local.x * t.scaleX, y: local.y * t.scaleY };
   const rotated = rotateVec(scaled, t.rotation);
   return { x: rotated.x + t.x, y: rotated.y + t.y };
}

/** A path region's LOCAL outline flattened to a polygon ring (the closed bezier sampled), for hit-test + bounds. */
function pathLocalRing(shape: Extract<RegionShape, { kind: 'path' }>): Vec2[] {
   return closedPolyline(shape.points, REGION_PATH_SMOOTHNESS, shape.handles);
}

/** The vertices of a unit regular polygon: circumradius 0.5, first vertex at -90deg (straight up). */
export function regularPolygonVertices(sides: number): Vec2[] {
   const vertices: Vec2[] = [];
   for (let i = 0; i < sides; i++) {
      const deg = -90 + (i * 360) / sides;
      const rad = (deg * Math.PI) / 180;
      vertices.push({ x: 0.5 * Math.cos(rad), y: 0.5 * Math.sin(rad) });
   }
   return vertices;
}

/** Even-odd (ray-cast) point-in-polygon; handles concave and self-intersecting rings (no validation). */
function pointInPolygon(point: Vec2, polygon: Vec2[]): boolean {
   let inside = false;
   for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].x, yi = polygon[i].y;
      const xj = polygon[j].x, yj = polygon[j].y;
      const intersects = yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
      if (intersects) inside = !inside;
   }
   return inside;
}

/** The LOCAL polygon ring for a shape, or `null` for the ellipse (which is not polygonal). */
function localRing(shape: RegionShape): Vec2[] | null {
   switch (shape.kind) {
      case 'rect':
         return [{ x: -0.5, y: -0.5 }, { x: 0.5, y: -0.5 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 }];
      case 'regularPolygon':
         return regularPolygonVertices(shape.sides);
      case 'polygon':
         return shape.points;
      case 'path':
         return pathLocalRing(shape);
      case 'ellipse':
         return null;
   }
}

/** Whether `worldPoint` lies inside `region`. */
export function regionContainsWorld(region: MapRegion, worldPoint: Vec2): boolean {
   const local = regionWorldToLocal(region.transform, worldPoint);
   switch (region.shape.kind) {
      case 'rect':
         // Unit rect [-0.5, 0.5]^2, boundary inclusive (the frozen box test, not even-odd which is
         // ambiguous on an edge/corner).
         return Math.abs(local.x) <= 0.5 && Math.abs(local.y) <= 0.5;
      case 'ellipse':
         // Unit circle of radius 0.5: inside when x^2 + y^2 <= 0.25.
         return local.x * local.x + local.y * local.y <= 0.25;
      default: {
         const ring = localRing(region.shape);
         if (!ring || ring.length < 3) return false; // open path, or a degenerate ring
         return pointInPolygon(local, ring);
      }
   }
}

/**
 * The region's centroid in WORLD space - the upright label anchor. Parametric kinds sit at their
 * transform origin; point kinds use the area-weighted centroid of their transformed ring, falling back to
 * the vertex mean for a degenerate (zero-area) ring.
 */
export function regionCentroidWorld(region: MapRegion): Vec2 {
   const { shape, transform } = region;
   if (shape.kind === 'rect' || shape.kind === 'ellipse' || shape.kind === 'regularPolygon') {
      return { x: transform.x, y: transform.y };
   }
   const localRing = shape.kind === 'polygon' ? shape.points : pathLocalRing(shape);
   const worldPoints = localRing.map((point) => regionLocalToWorld(transform, point));
   return polygonCentroid(worldPoints);
}

/** Area-weighted centroid of a polygon ring, with a vertex-mean fallback for a near-zero area. */
function polygonCentroid(points: Vec2[]): Vec2 {
   if (points.length === 0) return { x: 0, y: 0 };
   let areaTwice = 0;
   let cx = 0;
   let cy = 0;
   for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const cross = points[j].x * points[i].y - points[i].x * points[j].y;
      areaTwice += cross;
      cx += (points[j].x + points[i].x) * cross;
      cy += (points[j].y + points[i].y) * cross;
   }
   if (Math.abs(areaTwice) < 1e-6) {
      const mean = points.reduce((acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }), { x: 0, y: 0 });
      return { x: mean.x / points.length, y: mean.y / points.length };
   }
   return { x: cx / (3 * areaTwice), y: cy / (3 * areaTwice) };
}

/**
 * The region's axis-aligned bounding box in WORLD space - viewport culling + the enter fly-in `fromRect`
 * seed. A rotated ellipse uses the exact rotated-ellipse extent; every polygonal kind takes the min/max of
 * its transformed vertices (exact for those).
 */
export function regionWorldAABB(region: MapRegion): MapRegionBounds {
   const { shape, transform } = region;
   if (shape.kind === 'ellipse') {
      // Semi-axes of the scaled unit circle, then the rotated-ellipse AABB half-extents.
      const a = 0.5 * transform.scaleX;
      const b = 0.5 * transform.scaleY;
      const rad = (transform.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const halfWidth = Math.hypot(a * cos, b * sin);
      const halfHeight = Math.hypot(a * sin, b * cos);
      return { x: transform.x - halfWidth, y: transform.y - halfHeight, width: halfWidth * 2, height: halfHeight * 2 };
   }
   // Local hull points for every non-ellipse kind (a path flattens its closed curve so the bound covers the bulge).
   const localPoints: Vec2[] =
      shape.kind === 'rect'
         ? [{ x: -0.5, y: -0.5 }, { x: 0.5, y: -0.5 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 }]
         : shape.kind === 'regularPolygon'
           ? regularPolygonVertices(shape.sides)
           : shape.kind === 'polygon'
             ? shape.points
             : pathLocalRing(shape);
   const worldPoints = localPoints.map((point) => regionLocalToWorld(transform, point));
   if (worldPoints.length === 0) return { x: transform.x, y: transform.y, width: 0, height: 0 };
   let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
   for (const point of worldPoints) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
   }
   return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
