// -- React Imports --
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject, type WheelEvent as ReactWheelEvent } from 'react';

// -- Camera Imports --
import { zoomToCursor } from '@/lib/maps/mapCamera';
import { fitViewportToBounds } from '@/lib/maps/mapAssembly';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { Rect } from '@/lib/board/boardSnapping';
import type { Viewport } from '@/lib/types/board';

/*
 * Ephemeral camera for the assemble surface: pan/zoom over the assembly's world bounds, kept in local
 * state and NOT persisted (the node's saved viewport is for the baked map, in different coordinates). It
 * frames the bounds on mount and the first time layers appear, and honors the toolbar's Fit request. The
 * live camera stays here so a pan is transform-only, mirroring the main map camera.
 */

interface UseAssembleCameraResult {
   viewport: Viewport;
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerMove: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
   onWheel: (event: ReactWheelEvent) => void;
}

export function useAssembleCamera(surfaceRef: RefObject<HTMLElement | null>, bounds: Rect | null): UseAssembleCameraResult {
   const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
   // The freshest bounds, read by fit callbacks without re-binding them each render.
   const boundsRef = useRef(bounds);
   useEffect(() => { boundsRef.current = bounds; }, [bounds]);

   const measureClip = useCallback(() => {
      const el = surfaceRef.current;
      return { width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0 };
   }, [surfaceRef]);

   const fit = useCallback(() => {
      const current = boundsRef.current;
      if (current) setViewport(fitViewportToBounds(current, measureClip()));
   }, [measureClip]);

   // Frame on mount, and again the first time the assembly gains content (an empty node's first layer).
   const hasContent = bounds !== null;
   const framedContent = useRef(false);
   useEffect(() => {
      if (!hasContent || framedContent.current) return;
      framedContent.current = true;
      fit();
   }, [hasContent, fit]);

   // Honor the toolbar's Fit request (shared nonce with the main map camera).
   const fitNonce = useMapStore((state) => state.fitNonce);
   const seenFitNonce = useRef(fitNonce);
   useEffect(() => {
      if (fitNonce === seenFitNonce.current) return;
      seenFitNonce.current = fitNonce;
      fit();
   }, [fitNonce, fit]);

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
      setViewport((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
   }, []);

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
      setViewport((v) => zoomToCursor(v, event.clientX - rect.left, event.clientY - rect.top, v.zoom * factor));
   }, [surfaceRef]);

   return { viewport, onPointerDown, onPointerMove, onPointerUp, onWheel };
}
