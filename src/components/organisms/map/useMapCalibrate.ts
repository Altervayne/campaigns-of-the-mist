// -- React Imports --
import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

// -- Camera Imports --
import { screenToWorld } from '@/lib/maps/mapCamera';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { ScaleSegment } from '@/lib/maps/mapScale';

/*
 * Scale calibration pick: while the calibrate tool is armed, two clicks on the surface define a segment of a
 * known real distance. The first click drops endpoint A; a live preview tracks the cursor to A; the second
 * click sets endpoint B and freezes the segment for the confirm popover. Points convert screen->world so the
 * segment is stored in level-0 coords (like every other authoring gesture). A press that drags past the slop
 * is not a click. The pick resets when the tool disarms (the caller passes `armed`).
 */

/** Movement (screen px) under which a press counts as a click, not a drag. */
const CLICK_SLOP_PX = 5;

/** A screen or world point. */
interface Point {
   x: number;
   y: number;
}

interface UseMapCalibrateResult {
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerMove: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
   /** The placed first endpoint (world coords), or `null` before the first click. */
   first: Point | null;
   /** The live cursor (world coords) while dragging the preview toward B, or `null`. */
   cursor: Point | null;
   /** The frozen two-point segment awaiting confirmation, or `null`. */
   pending: ScaleSegment | null;
   /** Clears any in-progress pick (on cancel/confirm). */
   reset: () => void;
}

export function useMapCalibrate(
   surfaceRef: RefObject<HTMLElement | null>,
   viewport: Viewport,
   armed: boolean,
): UseMapCalibrateResult {
   const startScreen = useRef<Point | null>(null);
   const [first, setFirst] = useState<Point | null>(null);
   const [cursor, setCursor] = useState<Point | null>(null);
   const [pending, setPending] = useState<ScaleSegment | null>(null);

   const reset = useCallback(() => {
      startScreen.current = null;
      setFirst(null);
      setCursor(null);
      setPending(null);
   }, []);

   // A tool switch away from calibrate abandons any half-drawn pick. Reconciled during render (not an effect)
   // so a re-arm always starts clean, without a churn frame showing a stale segment.
   const [wasArmed, setWasArmed] = useState(armed);
   if (wasArmed !== armed) {
      setWasArmed(armed);
      // Clear the pick state directly (the ref is press-scoped, so it needs no touch here).
      if (!armed && (first || cursor || pending)) {
         setFirst(null);
         setCursor(null);
         setPending(null);
      }
   }

   const worldOf = useCallback((event: ReactPointerEvent): Point => {
      const rect = surfaceRef.current?.getBoundingClientRect();
      const local = { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
      return screenToWorld(local.x, local.y, { left: 0, top: 0 }, viewport);
   }, [surfaceRef, viewport]);

   const onPointerDown = useCallback((event: ReactPointerEvent) => {
      if (event.button !== 0 || pending) return;
      startScreen.current = { x: event.clientX, y: event.clientY };
   }, [pending]);

   const onPointerMove = useCallback((event: ReactPointerEvent) => {
      if (!first || pending) return;
      setCursor(worldOf(event)); // live preview from A to the cursor
   }, [first, pending, worldOf]);

   const onPointerUp = useCallback((event: ReactPointerEvent) => {
      const origin = startScreen.current;
      startScreen.current = null;
      if (!origin) return;
      if (Math.abs(event.clientX - origin.x) >= CLICK_SLOP_PX || Math.abs(event.clientY - origin.y) >= CLICK_SLOP_PX) return; // a drag, not a click
      const point = worldOf(event);
      if (!first) {
         setFirst(point);
         setCursor(point);
      } else {
         setPending({ ax: first.x, ay: first.y, bx: point.x, by: point.y });
         setCursor(null);
      }
   }, [first, worldOf]);

   return { onPointerDown, onPointerMove, onPointerUp, first, cursor, pending, reset };
}
