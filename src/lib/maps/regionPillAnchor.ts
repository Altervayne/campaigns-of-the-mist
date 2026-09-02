// -- Type Imports --
import type { MapRegionBounds } from '@/lib/types/map';

/*
 * Screen-space placement for a region's chrome pill. The pill anchors at the region's projected top-left
 * corner plus an inset, but it's the only way to enter the child map - so while any part of the region is
 * still on-screen the anchor is clamped to stay inside the visible surface (never scrolls out of reach).
 * Once the region's box is fully off-screen the pill hides. Pure math, no DOM.
 */

/** Clamp `v` into `[min, max]` (max wins when the range is inverted, i.e. a surface narrower than 2x inset). */
function clamp(v: number, min: number, max: number): number {
   return Math.min(Math.max(v, min), max);
}

/**
 * The pill's screen anchor for a region box (screen coords) over a visible surface of `size`, or `null`
 * when the box lies fully outside the surface. `inset` keeps the anchor off the surface edge.
 */
export function pillScreenAnchor(
   box: MapRegionBounds,
   size: { width: number; height: number },
   inset: number,
): { left: number; top: number } | null {
   // Fully off-screen: the box shares no area with the visible surface.
   if (box.x + box.width <= 0 || box.y + box.height <= 0 || box.x >= size.width || box.y >= size.height) return null;
   return {
      left: clamp(box.x + inset, inset, size.width - inset),
      top: clamp(box.y + inset, inset, size.height - inset),
   };
}
