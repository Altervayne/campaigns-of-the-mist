// -- Local Imports --
import { centerViewport } from '@/lib/board/boardCoordinates';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapDims } from '@/lib/types/map';

/*
 * Camera math for the map surface. The world layer renders with
 * `transform: translate(viewport.x, viewport.y) scale(viewport.zoom)` and `transform-origin: 0 0`,
 * exactly like the board, so the bounds-free board helpers (`screenToWorld`, `screenDeltaToWorld`,
 * `centerViewport`) apply unchanged and are re-exported here. Only `clampZoom` / `zoomToCursor` /
 * `fitViewport` are re-implemented, because the board versions bake MAX_ZOOM=2 and a large map must
 * fit far below that and push in past native resolution.
 */
export { screenToWorld, screenDeltaToWorld } from '@/lib/board/boardCoordinates';

/** Wide zoom range: well below the board's MIN so a large map fits, above 1 so the image can be inspected. */
export const MAP_MIN_ZOOM = 0.02;
export const MAP_MAX_ZOOM = 8;

/** Clamps a zoom value into {@link MAP_MIN_ZOOM}..{@link MAP_MAX_ZOOM}. */
export function clampZoom(zoom: number): number {
   return Math.min(MAP_MAX_ZOOM, Math.max(MAP_MIN_ZOOM, zoom));
}

/**
 * Returns the viewport after a wheel zoom toward the cursor: the zoom is set to `nextZoom` (clamped)
 * and `x/y` are adjusted so the world point under the cursor stays under it. `localX/localY` are the
 * cursor's position within the clip layer (already offset by its bounding rect).
 */
export function zoomToCursor(viewport: Viewport, localX: number, localY: number, nextZoom: number): Viewport {
   const zoom = clampZoom(nextZoom);
   const worldX = (localX - viewport.x) / viewport.zoom;
   const worldY = (localY - viewport.y) / viewport.zoom;
   return { zoom, x: localX - worldX * zoom, y: localY - worldY * zoom };
}

/**
 * Returns the viewport that frames the whole image centered in a clip of `clip`, with `padding` screen
 * px of margin and the zoom clamped to the allowed range. A zero clip or degenerate image returns the
 * origin viewport, so a first-frame miss never yields NaN.
 */
export function fitViewport(dims: MapDims, clip: { width: number; height: number }, padding = 32): Viewport {
   if (clip.width <= 0 || clip.height <= 0 || dims.width <= 0 || dims.height <= 0) return { x: 0, y: 0, zoom: 1 };
   const availWidth = Math.max(1, clip.width - 2 * padding);
   const availHeight = Math.max(1, clip.height - 2 * padding);
   const zoom = clampZoom(Math.min(availWidth / dims.width, availHeight / dims.height));
   return centerViewport({ x: dims.width / 2, y: dims.height / 2 }, clip, zoom);
}
