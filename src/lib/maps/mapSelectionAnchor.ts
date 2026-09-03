// -- Geometry Imports --
import { regionWorldAABB, regionCentroidWorld } from '@/lib/maps/regionGeometry';

// -- Type Imports --
import type { MapMeasurement, MapPath, MapPin, MapRegion, MapRegionBounds } from '@/lib/types/map';

/*
 * The WORLD-space anchor box for the current map selection, driving the floating selection toolbar's
 * placement. Every kind resolves to an axis-aligned bounding box in level-0 (source) px: a region reuses
 * regionWorldAABB, a path/measurement bounds its flat coord pairs, a pin sits at its point (widened by a
 * nominal marker radius). Pure - no React, no DOM, no screen projection (the toolbar does that with the
 * live viewport). Degenerate input never yields NaN: a point-only path collapses to that point, a zero-area
 * region falls back to its centroid.
 */

/** Nominal WORLD half-extent for a pin's anchor box; the on-screen marker clearance is screen-space (the toolbar's). */
const PIN_ANCHOR_RADIUS = 4;

/** The selection kinds the toolbar anchors to (a quick stamp is distinct from a POI: it is not colourable). */
export type SelectionAnchorKind = 'poi' | 'quick' | 'region' | 'path' | 'measurement';

export interface SelectionAnchor {
   kind: SelectionAnchorKind;
   aabb: MapRegionBounds;
}

/** The axis-aligned bounds of a flat `[x0, y0, x1, y1, ...]` array; a single point (or empty) yields a zero box. */
export function pointsAABB(points: number[]): MapRegionBounds {
   if (points.length < 2) return { x: points[0] ?? 0, y: points[1] ?? 0, width: 0, height: 0 };
   let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
   for (let i = 0; i + 1 < points.length; i += 2) {
      const x = points[i];
      const y = points[i + 1];
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
   }
   return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** A region's world AABB, falling back to a zero box at its centroid for a non-finite or zero-area result. */
function regionAnchorAABB(region: MapRegion): MapRegionBounds {
   const aabb = regionWorldAABB(region);
   const finite = Number.isFinite(aabb.x) && Number.isFinite(aabb.y) && Number.isFinite(aabb.width) && Number.isFinite(aabb.height);
   if (finite && (aabb.width > 0 || aabb.height > 0)) return aabb;
   const centroid = regionCentroidWorld(region);
   return { x: centroid.x, y: centroid.y, width: 0, height: 0 };
}

/** The pin's anchor box: its world point widened by the nominal marker radius. */
function pinAnchorAABB(pin: MapPin): MapRegionBounds {
   return { x: pin.x - PIN_ANCHOR_RADIUS, y: pin.y - PIN_ANCHOR_RADIUS, width: PIN_ANCHOR_RADIUS * 2, height: PIN_ANCHOR_RADIUS * 2 };
}

/** The world anchor for whichever object is selected (at most one), or `null` when nothing is. */
export function selectionAnchorWorld(selection: {
   pin?: MapPin | null;
   region?: MapRegion | null;
   path?: MapPath | null;
   measurement?: MapMeasurement | null;
}): SelectionAnchor | null {
   const { pin, region, path, measurement } = selection;
   if (region) return { kind: 'region', aabb: regionAnchorAABB(region) };
   if (pin) return { kind: pin.kind === 'quick' ? 'quick' : 'poi', aabb: pinAnchorAABB(pin) };
   if (path) return { kind: 'path', aabb: pointsAABB(path.points) };
   if (measurement) return { kind: 'measurement', aabb: pointsAABB(measurement.points) };
   return null;
}
