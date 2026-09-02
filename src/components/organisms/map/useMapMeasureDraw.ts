// -- React Imports --
import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

// -- Camera Imports --
import { screenToWorld } from '@/lib/maps/mapCamera';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapSnapController } from './useMapSnap';

/*
 * The measure-tool create gesture: a single press-drag defines a measurement's two points in level-0/world
 * coords. Pointer-down anchors the start; the cursor tracks a live preview to the second point; pointer-up
 * commits `[startX, startY, endX, endY]` through `onCommit`. The two points read as a ruler's ends or a
 * compass's center + edge, per the armed sub-kind (the caller binds `onCommit`). A press with no drag past the
 * slop commits nothing (a stray click). Points convert screen->world like every other gesture, so a measurement
 * survives zoom + tiling. Pan gestures (right/middle/Space-Alt) ride the surface's capture layer, never here.
 */

/** Movement (screen px) under which a press counts as a click, not a drag - too small to be a measurement. */
const MIN_DRAG_PX = 5;

/** A screen or world point. */
export interface MeasureDrawPoint {
   x: number;
   y: number;
}

interface UseMapMeasureDrawResult {
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerMove: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
   /** The drag's anchor (world coords) while dragging, or `null` when idle. */
   start: MeasureDrawPoint | null;
   /** The live cursor (world coords) while dragging, or `null` when idle. */
   cursor: MeasureDrawPoint | null;
}

export function useMapMeasureDraw(
   surfaceRef: RefObject<HTMLElement | null>,
   viewport: Viewport,
   armed: boolean,
   onCommit: (points: number[]) => void,
   snap: MapSnapController,
): UseMapMeasureDrawResult {
   const origin = useRef<{ sx: number; sy: number; world: MeasureDrawPoint } | null>(null);
   const [start, setStart] = useState<MeasureDrawPoint | null>(null);
   const [cursor, setCursor] = useState<MeasureDrawPoint | null>(null);

   // A tool switch away from measure abandons a half-drawn drag. Reconciled during render (not an effect) so a
   // re-arm always starts clean, without a churn frame showing a stale preview.
   const [wasArmed, setWasArmed] = useState(armed);
   if (wasArmed !== armed) {
      setWasArmed(armed);
      // Clear the preview state directly (the press-scoped ref is untouched here; a new press overwrites it,
      // and the disarmed tool no longer binds a pointer-up to read a stale anchor).
      if (!armed && (start || cursor)) {
         setStart(null);
         setCursor(null);
      }
   }

   const worldOf = useCallback((event: ReactPointerEvent): MeasureDrawPoint => {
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
      const dragged = anchor && (Math.abs(event.clientX - anchor.sx) >= MIN_DRAG_PX || Math.abs(event.clientY - anchor.sy) >= MIN_DRAG_PX);
      if (anchor && dragged) {
         const raw = worldOf(event);
         const end = snap.snap(raw.x, raw.y, viewport.zoom, event.shiftKey);
         onCommit([anchor.world.x, anchor.world.y, end.x, end.y]);
      }
      snap.clearIndicator(); // the run is over (the tool stays armed for the next); drop the marker
   }, [worldOf, onCommit, snap, viewport.zoom]);

   return { onPointerDown, onPointerMove, onPointerUp, start, cursor };
}
