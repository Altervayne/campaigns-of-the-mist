// -- React Imports --
import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

// -- Camera Imports --
import { screenToWorld } from '@/lib/maps/mapCamera';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapDims, MapRegionBounds } from '@/lib/types/map';

/*
 * Region authoring: drag a rectangle on the surface to define a child area. The drag is tracked in the
 * surface's screen space for a live preview, then converted to the node's source (level-0) space and
 * clamped to the image bounds on release - the world layer renders at level-0 coordinates, so a
 * screen->world conversion already yields level-0 pixels. A too-small drag is discarded (a stray click).
 */

/** Minimum on-screen drag (px) before a rectangle counts as a region, not a click. */
const MIN_DRAG_PX = 6;

/** A rectangle in the surface's screen (client-relative) space, for the live preview. */
export interface ScreenBox {
   left: number;
   top: number;
   width: number;
   height: number;
}

interface UseMapRegionDrawResult {
   /** The live preview rectangle while dragging, or `null`. */
   preview: ScreenBox | null;
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerMove: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
}

export function useMapRegionDraw(
   surfaceRef: RefObject<HTMLElement | null>,
   viewport: Viewport,
   dims: MapDims,
   onCreate: (bounds: MapRegionBounds) => void,
): UseMapRegionDrawResult {
   const start = useRef<{ x: number; y: number } | null>(null);
   const [preview, setPreview] = useState<ScreenBox | null>(null);

   const localPoint = useCallback((event: ReactPointerEvent) => {
      const rect = surfaceRef.current?.getBoundingClientRect();
      return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
   }, [surfaceRef]);

   const onPointerDown = useCallback((event: ReactPointerEvent) => {
      start.current = localPoint(event);
      setPreview({ left: start.current.x, top: start.current.y, width: 0, height: 0 });
      try {
         (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
      } catch {
         // A stale pointer id can reject capture; drawing still works without it.
      }
   }, [localPoint]);

   const onPointerMove = useCallback((event: ReactPointerEvent) => {
      if (!start.current) return;
      const point = localPoint(event);
      setPreview({
         left: Math.min(start.current.x, point.x),
         top: Math.min(start.current.y, point.y),
         width: Math.abs(point.x - start.current.x),
         height: Math.abs(point.y - start.current.y),
      });
   }, [localPoint]);

   const onPointerUp = useCallback((event: ReactPointerEvent) => {
      const origin = start.current;
      start.current = null;
      setPreview(null);
      try {
         (event.currentTarget as Element).releasePointerCapture?.(event.pointerId);
      } catch {
         // No active capture to release.
      }
      if (!origin) return;
      const end = localPoint(event);
      if (Math.abs(end.x - origin.x) < MIN_DRAG_PX && Math.abs(end.y - origin.y) < MIN_DRAG_PX) return; // a click, not a drag

      const a = screenToWorld(origin.x, origin.y, { left: 0, top: 0 }, viewport);
      const b = screenToWorld(end.x, end.y, { left: 0, top: 0 }, viewport);
      const minX = Math.max(0, Math.min(a.x, b.x));
      const minY = Math.max(0, Math.min(a.y, b.y));
      const maxX = Math.min(dims.width, Math.max(a.x, b.x));
      const maxY = Math.min(dims.height, Math.max(a.y, b.y));
      if (maxX - minX < 1 || maxY - minY < 1) return; // fully outside the image
      onCreate({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
   }, [localPoint, viewport, dims, onCreate]);

   return { preview, onPointerDown, onPointerMove, onPointerUp };
}
