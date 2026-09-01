// -- React Imports --
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject, type WheelEvent as ReactWheelEvent } from 'react';

// -- Camera Imports --
import { fitViewport, zoomToCursor } from '@/lib/maps/mapCamera';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapDims } from '@/lib/types/map';

/*
 * The map camera: local per-frame pan/zoom state over the world layer, seeded from the map's saved
 * viewport (or a fit) and debounce-persisted through the store. Live viewport lives here, not in the
 * store, so a pan is transform-only with no store churn; the store persists only the settled result.
 * The surface unmounts on tab switch, so the seed re-runs on every activation.
 */

interface UseMapCameraResult {
   viewport: Viewport;
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerMove: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
   onWheel: (event: ReactWheelEvent) => void;
   /** Re-frames the whole image centered in the surface. */
   fitToView: () => void;
}

export function useMapCamera(surfaceRef: RefObject<HTMLElement | null>, mapId: string, dims: MapDims, saved: Viewport | null): UseMapCameraResult {
   const { saveViewport, setLiveZoom } = useMapActions();
   const [viewport, setViewport] = useState<Viewport>(saved ?? { x: 0, y: 0, zoom: 1 });

   /** Synchronous surface measure, so a fit works on the first frame without waiting for a ResizeObserver. */
   const measureClip = useCallback(() => {
      const el = surfaceRef.current;
      return { width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0 };
   }, [surfaceRef]);

   const fitToView = useCallback(() => {
      setViewport(fitViewport(dims, measureClip()));
   }, [dims, measureClip]);

   // Seed on (re)mount and whenever the map or its image changes: restore the saved camera, else fit. A
   // seed is a pure view restore, so it does NOT re-persist (that would churn the row on every open).
   useEffect(() => {
      setViewport(saved ?? fitViewport(dims, measureClip()));
      // Re-seed only on identity/dimension change, not on every saved-object identity flip during panning.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [mapId, dims.width, dims.height]);

   // Publish the live zoom for the chrome toolbar readout (fires on zoom only - pan keeps zoom, so no churn).
   useEffect(() => {
      setLiveZoom(viewport.zoom);
   }, [viewport.zoom, setLiveZoom]);

   // Honor the toolbar's Fit request: re-frame when the store's fit nonce advances past the mount value.
   const fitNonce = useMapStore((state) => state.fitNonce);
   const seenFitNonce = useRef(fitNonce);
   useEffect(() => {
      if (fitNonce === seenFitNonce.current) return;
      seenFitNonce.current = fitNonce;
      fitToView();
   }, [fitNonce, fitToView]);

   const dragging = useRef<{ x: number; y: number } | null>(null);

   const onPointerDown = useCallback((event: ReactPointerEvent) => {
      dragging.current = { x: event.clientX, y: event.clientY };
      try {
         (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
      } catch {
         // A stale pointer id can reject capture; dragging still works without it.
      }
   }, []);

   const onPointerMove = useCallback((event: ReactPointerEvent) => {
      if (!dragging.current) return;
      const dx = event.clientX - dragging.current.x;
      const dy = event.clientY - dragging.current.y;
      dragging.current = { x: event.clientX, y: event.clientY };
      setViewport((v) => {
         const next = { ...v, x: v.x + dx, y: v.y + dy };
         saveViewport(mapId, next);
         return next;
      });
   }, [mapId, saveViewport]);

   const onPointerUp = useCallback((event: ReactPointerEvent) => {
      dragging.current = null;
      try {
         (event.currentTarget as Element).releasePointerCapture?.(event.pointerId);
      } catch {
         // No active capture to release; nothing to do.
      }
   }, []);

   const onWheel = useCallback((event: ReactWheelEvent) => {
      const rect = surfaceRef.current?.getBoundingClientRect();
      if (!rect) return;
      const factor = Math.exp(-event.deltaY * 0.0015);
      setViewport((v) => {
         const next = zoomToCursor(v, event.clientX - rect.left, event.clientY - rect.top, v.zoom * factor);
         saveViewport(mapId, next);
         return next;
      });
   }, [surfaceRef, mapId, saveViewport]);

   return { viewport, onPointerDown, onPointerMove, onPointerUp, onWheel, fitToView };
}
