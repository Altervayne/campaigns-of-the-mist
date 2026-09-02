// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapDims } from '@/lib/types/map';

/*
 * Minimap math for the map surface. Pure geometry, no React. The minimap is a constant on-screen thumbnail
 * of the whole node (level-0 dims) with a rectangle marking the camera's current view. The box preserves the
 * source aspect ratio; the view rectangle is the visible world rect projected into the box and clamped to it,
 * so an over-zoomed-out camera never spills the frame. A point picked inside the box maps back to a world
 * (level-0) point for recentering.
 */

/** The minimap thumbnail's on-screen size, preserving the source aspect ratio. */
export interface MinimapBox {
   width: number;
   height: number;
}

/** The camera-view rectangle inside the minimap box (screen px, box-local). */
export interface MinimapRect {
   left: number;
   top: number;
   width: number;
   height: number;
}

/** Clamps `value` into [min, max]. */
function clamp(value: number, min: number, max: number): number {
   return Math.min(max, Math.max(min, value));
}

/** The minimap box for a node, fitting `longEdge` on the source's longer side and preserving aspect. */
export function minimapBox(dims: MapDims, longEdge: number): MinimapBox {
   if (dims.width <= 0 || dims.height <= 0) return { width: longEdge, height: longEdge };
   return dims.width >= dims.height
      ? { width: longEdge, height: longEdge * (dims.height / dims.width) }
      : { width: longEdge * (dims.width / dims.height), height: longEdge };
}

/**
 * The camera-view rectangle inside the minimap box: the visible world rect (derived from the viewport and the
 * surface clip) scaled into the box and clamped to its bounds. A degenerate camera returns the full box.
 */
export function minimapViewportRect(dims: MapDims, viewport: Viewport, clip: { width: number; height: number }, box: MinimapBox): MinimapRect {
   if (dims.width <= 0 || dims.height <= 0 || viewport.zoom <= 0) return { left: 0, top: 0, width: box.width, height: box.height };
   const sx = box.width / dims.width;
   const sy = box.height / dims.height;
   // Visible world rect: the surface's top-left maps to world (-x/zoom, -y/zoom), spanning clip/zoom.
   const worldLeft = -viewport.x / viewport.zoom;
   const worldTop = -viewport.y / viewport.zoom;
   const worldRight = worldLeft + clip.width / viewport.zoom;
   const worldBottom = worldTop + clip.height / viewport.zoom;
   const left = clamp(worldLeft * sx, 0, box.width);
   const top = clamp(worldTop * sy, 0, box.height);
   const right = clamp(worldRight * sx, 0, box.width);
   const bottom = clamp(worldBottom * sy, 0, box.height);
   return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** Maps a point inside the minimap box back to a world (level-0) point, clamped to the source bounds. */
export function minimapPointToWorld(dims: MapDims, box: MinimapBox, boxX: number, boxY: number): { x: number; y: number } {
   if (box.width <= 0 || box.height <= 0) return { x: 0, y: 0 };
   const x = clamp(boxX / box.width, 0, 1) * dims.width;
   const y = clamp(boxY / box.height, 0, 1) * dims.height;
   return { x, y };
}
