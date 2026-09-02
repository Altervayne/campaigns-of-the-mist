// -- React Imports --
import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

// -- Camera Imports --
import { screenToWorld } from '@/lib/maps/mapCamera';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapDims, MapRegionBounds } from '@/lib/types/map';
import type { MapSnapController } from './useMapSnap';

/*
 * Region authoring: drag a rectangle on the surface to define a child area (a rect / ellipse / regular polygon,
 * per the armed kind). The drag is tracked in the node's source (level-0) space so the live preview and the
 * committed bounds share one snapped geometry; both corners snap to the node's significant points. On release
 * the bounds are clamped to the image. A too-small drag is discarded (a stray click). Points convert
 * screen->world like every other gesture, so the area survives zoom + tiling.
 */

/** Minimum on-screen drag (px) before a rectangle counts as a region, not a click. */
const MIN_DRAG_PX = 6;

/** A world (level-0) point. */
export interface RegionDrawPoint {
   x: number;
   y: number;
}

interface UseMapRegionDrawResult {
   /** The drag's anchor corner (world coords) while dragging, or `null` when idle. */
   start: RegionDrawPoint | null;
   /** The live opposite corner (world coords) while dragging, or `null` when idle. */
   cursor: RegionDrawPoint | null;
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerMove: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
}

export function useMapRegionDraw(
   surfaceRef: RefObject<HTMLElement | null>,
   viewport: Viewport,
   dims: MapDims,
   onCreate: (bounds: MapRegionBounds) => void,
   snap: MapSnapController,
): UseMapRegionDrawResult {
   const origin = useRef<{ sx: number; sy: number; world: RegionDrawPoint } | null>(null);
   const [start, setStart] = useState<RegionDrawPoint | null>(null);
   const [cursor, setCursor] = useState<RegionDrawPoint | null>(null);

   const worldOf = useCallback((event: ReactPointerEvent): RegionDrawPoint => {
      const rect = surfaceRef.current?.getBoundingClientRect();
      const local = { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
      return screenToWorld(local.x, local.y, { left: 0, top: 0 }, viewport);
   }, [surfaceRef, viewport]);

   const onPointerDown = useCallback((event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      const raw = worldOf(event);
      const world = snap.snap(raw.x, raw.y, viewport.zoom, event.shiftKey); // anchor snaps to a significant point
      origin.current = { sx: event.clientX, sy: event.clientY, world };
      setStart(world);
      setCursor(world);
      try {
         (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
      } catch {
         // A stale pointer id can reject capture; drawing still works without it.
      }
   }, [worldOf, snap, viewport.zoom]);

   const onPointerMove = useCallback((event: ReactPointerEvent) => {
      if (!origin.current) return;
      const raw = worldOf(event);
      setCursor(snap.snap(raw.x, raw.y, viewport.zoom, event.shiftKey));
   }, [worldOf, snap, viewport.zoom]);

   const onPointerUp = useCallback((event: ReactPointerEvent) => {
      const anchor = origin.current;
      origin.current = null;
      setStart(null);
      setCursor(null);
      try {
         (event.currentTarget as Element).releasePointerCapture?.(event.pointerId);
      } catch {
         // No active capture to release.
      }
      snap.clearIndicator(); // the drag is over; drop the marker
      if (!anchor) return;
      if (Math.abs(event.clientX - anchor.sx) < MIN_DRAG_PX && Math.abs(event.clientY - anchor.sy) < MIN_DRAG_PX) return; // a click, not a drag
      const raw = worldOf(event);
      const end = snap.snap(raw.x, raw.y, viewport.zoom, event.shiftKey);
      const minX = Math.max(0, Math.min(anchor.world.x, end.x));
      const minY = Math.max(0, Math.min(anchor.world.y, end.y));
      const maxX = Math.min(dims.width, Math.max(anchor.world.x, end.x));
      const maxY = Math.min(dims.height, Math.max(anchor.world.y, end.y));
      if (maxX - minX < 1 || maxY - minY < 1) return; // fully outside the image
      onCreate({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
   }, [worldOf, snap, viewport.zoom, dims, onCreate]);

   return { start, cursor, onPointerDown, onPointerMove, onPointerUp };
}
