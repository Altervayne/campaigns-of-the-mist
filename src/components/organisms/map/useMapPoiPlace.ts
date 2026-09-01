// -- React Imports --
import { useCallback, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

// -- Camera Imports --
import { screenToWorld } from '@/lib/maps/mapCamera';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapDims } from '@/lib/types/map';

/*
 * POI placement: while the POI tool is armed, a click on the surface drops a pin at that world point. A
 * press that moves past the slop is treated as an aborted placement (no accidental pin from a stray drag),
 * and a click outside the image bounds is ignored. The world layer renders at level-0 coordinates, so a
 * screen->world conversion yields the level-0 position the pin stores.
 */

/** Movement (screen px) under which a press counts as a click (a placement), not a drag. */
const CLICK_SLOP_PX = 5;

interface UseMapPoiPlaceResult {
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
}

export function useMapPoiPlace(
   surfaceRef: RefObject<HTMLElement | null>,
   viewport: Viewport,
   dims: MapDims,
   onPlace: (x: number, y: number) => void,
): UseMapPoiPlaceResult {
   const start = useRef<{ x: number; y: number } | null>(null);

   const onPointerDown = useCallback((event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      start.current = { x: event.clientX, y: event.clientY };
   }, []);

   const onPointerUp = useCallback((event: ReactPointerEvent) => {
      const origin = start.current;
      start.current = null;
      if (!origin) return;
      if (Math.abs(event.clientX - origin.x) >= CLICK_SLOP_PX || Math.abs(event.clientY - origin.y) >= CLICK_SLOP_PX) return; // a drag, not a click

      const rect = surfaceRef.current?.getBoundingClientRect();
      const local = { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
      const world = screenToWorld(local.x, local.y, { left: 0, top: 0 }, viewport);
      if (world.x < 0 || world.y < 0 || world.x > dims.width || world.y > dims.height) return; // outside the image
      onPlace(world.x, world.y);
   }, [surfaceRef, viewport, dims, onPlace]);

   return { onPointerDown, onPointerUp };
}
