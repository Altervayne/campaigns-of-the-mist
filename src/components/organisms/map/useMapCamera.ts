// -- React Imports --
import { useCallback, useEffect, useRef, useState, type RefObject, type WheelEvent as ReactWheelEvent } from 'react';

// -- Camera Imports --
import { centerViewport } from '@/lib/board/boardCoordinates';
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
 * The surface unmounts on tab switch, so the seed re-runs on every activation. Panning is not a tool:
 * `beginPan` is armed from a screen anchor by the surface's pan gestures (right/middle/Space-Alt drag)
 * regardless of the active tool, and tracks the drag on window listeners so it survives leaving the surface.
 */

interface UseMapCameraResult {
   viewport: Viewport;
   /** Starts a pan from a screen anchor; window listeners track the drag until release. */
   beginPan: (clientX: number, clientY: number) => void;
   /** True while a pan gesture is dragging (drives the grab/grabbing cursor). */
   isPanning: boolean;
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

   // Honor the toolbar's zoom-reset request: set zoom to 100% around the surface center, so the same world
   // point stays centered. Persists like a wheel zoom.
   const resetZoomNonce = useMapStore((state) => state.resetZoomNonce);
   const seenResetZoomNonce = useRef(resetZoomNonce);
   useEffect(() => {
      if (resetZoomNonce === seenResetZoomNonce.current) return;
      seenResetZoomNonce.current = resetZoomNonce;
      const clip = measureClip();
      setViewport((v) => {
         const next = zoomToCursor(v, clip.width / 2, clip.height / 2, 1);
         saveViewport(mapId, next);
         return next;
      });
   }, [resetZoomNonce, measureClip, mapId, saveViewport]);

   // Honor the minimap's recenter request: keep zoom, place the target world point at the surface center.
   const centerNonce = useMapStore((state) => state.centerNonce);
   const seenCenterNonce = useRef(centerNonce);
   useEffect(() => {
      if (centerNonce === seenCenterNonce.current) return;
      seenCenterNonce.current = centerNonce;
      const target = useMapStore.getState().centerTarget;
      if (!target) return;
      setViewport((v) => {
         const next = centerViewport(target, measureClip(), v.zoom);
         saveViewport(mapId, next);
         return next;
      });
   }, [centerNonce, measureClip, mapId, saveViewport]);

   const [isPanning, setIsPanning] = useState(false);

   // A pan tracks on window listeners (not pointer capture on the surface), so a gesture that starts over a
   // region/pin - or drifts off the surface mid-drag - keeps panning until release.
   const beginPan = useCallback((clientX: number, clientY: number) => {
      let last = { x: clientX, y: clientY };
      setIsPanning(true);
      const onMove = (event: PointerEvent) => {
         const dx = event.clientX - last.x;
         const dy = event.clientY - last.y;
         last = { x: event.clientX, y: event.clientY };
         setViewport((v) => {
            const next = { ...v, x: v.x + dx, y: v.y + dy };
            saveViewport(mapId, next);
            return next;
         });
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         setIsPanning(false);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   }, [mapId, saveViewport]);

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

   return { viewport, beginPan, isPanning, onWheel, fitToView };
}
