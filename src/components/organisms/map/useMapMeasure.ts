// -- React Imports --
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

// -- Camera Imports --
import { screenToWorld } from '@/lib/maps/mapCamera';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';

/*
 * The ephemeral measurement ruler: while the measure tool is armed, each left-click drops a vertex, extending
 * a polyline in level-0/world coords; a rubber-band segment tracks the cursor from the last vertex. Backspace
 * pops the last vertex; Enter, a double-click, or the surface's right-click (via the exposed `finish`) freezes
 * the current run (still shown), and a fresh click after a frozen run starts a new one. The measurement is
 * never persisted and never in undo - the caller's disarm
 * (a tool switch) and the node key both clear it. Points convert screen->world like every other gesture, so
 * the ruler survives zoom and tiling. A press that drags past the slop is a pan/no-op, not a click.
 */

/** Movement (screen px) under which a press counts as a click, not a drag. */
const CLICK_SLOP_PX = 5;

/** A screen or world point. */
export interface MeasurePoint {
   x: number;
   y: number;
}

interface UseMapMeasureResult {
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerMove: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
   onDoubleClick: () => void;
   /** Freezes a run of >= 2 (Enter, double-click, or a surface right-click); a fresh click begins a new one. */
   finish: () => void;
   /** The placed vertices (world coords), oldest first. */
   points: MeasurePoint[];
   /** The live cursor (world coords) while extending the run, or `null` when idle/frozen. */
   cursor: MeasurePoint | null;
   /** True once the run is frozen (Enter / double-click); a fresh click begins a new one. */
   finished: boolean;
   /** Clears the current measurement. */
   reset: () => void;
}

export function useMapMeasure(
   surfaceRef: RefObject<HTMLElement | null>,
   viewport: Viewport,
   armed: boolean,
): UseMapMeasureResult {
   const startScreen = useRef<MeasurePoint | null>(null);
   const [points, setPoints] = useState<MeasurePoint[]>([]);
   const [cursor, setCursor] = useState<MeasurePoint | null>(null);
   const [finished, setFinished] = useState(false);

   const reset = useCallback(() => {
      startScreen.current = null;
      setPoints([]);
      setCursor(null);
      setFinished(false);
   }, []);

   // A tool switch away from measure abandons the run. Reconciled during render (not an effect) so a re-arm
   // always starts clean, without a churn frame showing a stale line.
   const [wasArmed, setWasArmed] = useState(armed);
   if (wasArmed !== armed) {
      setWasArmed(armed);
      if (!armed && (points.length || cursor || finished)) {
         setPoints([]);
         setCursor(null);
         setFinished(false);
      }
   }

   const worldOf = useCallback((event: ReactPointerEvent): MeasurePoint => {
      const rect = surfaceRef.current?.getBoundingClientRect();
      const local = { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
      return screenToWorld(local.x, local.y, { left: 0, top: 0 }, viewport);
   }, [surfaceRef, viewport]);

   const onPointerDown = useCallback((event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      startScreen.current = { x: event.clientX, y: event.clientY };
   }, []);

   const onPointerMove = useCallback((event: ReactPointerEvent) => {
      if (finished || points.length === 0) return;
      setCursor(worldOf(event)); // rubber-band from the last vertex to the cursor
   }, [finished, points.length, worldOf]);

   const onPointerUp = useCallback((event: ReactPointerEvent) => {
      const origin = startScreen.current;
      startScreen.current = null;
      if (!origin) return;
      if (Math.abs(event.clientX - origin.x) >= CLICK_SLOP_PX || Math.abs(event.clientY - origin.y) >= CLICK_SLOP_PX) return; // a drag, not a click
      const point = worldOf(event);
      if (finished) {
         // A click after a frozen run starts a fresh measurement from here.
         setPoints([point]);
         setCursor(point);
         setFinished(false);
         return;
      }
      setPoints((prev) => [...prev, point]);
      setCursor(point);
   }, [finished, worldOf]);

   const finish = useCallback(() => {
      if (points.length < 2) return;
      setFinished(true);
      setCursor(null);
   }, [points.length]);

   const onDoubleClick = useCallback(() => {
      // The double-click's two clicks each dropped a vertex; drop the duplicate tail, then freeze at >= 2 points.
      const last = points[points.length - 1];
      const prev = points[points.length - 2];
      if (last && prev && last.x === prev.x && last.y === prev.y) {
         setPoints(points.slice(0, -1));
         if (points.length - 1 >= 2) {
            setFinished(true);
            setCursor(null);
         }
         return;
      }
      finish();
   }, [points, finish]);

   // Backspace pops the last vertex (re-opening a frozen run); Enter freezes a run of >= 2. Ignored while typing.
   useEffect(() => {
      if (!armed) return;
      const onKey = (event: KeyboardEvent) => {
         const el = document.activeElement as HTMLElement | null;
         if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
         if (event.key === 'Backspace') {
            event.preventDefault();
            setFinished(false);
            setPoints((prev) => prev.slice(0, -1));
         } else if (event.key === 'Enter') {
            event.preventDefault();
            finish();
         }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
   }, [armed, finish]);

   return { onPointerDown, onPointerMove, onPointerUp, onDoubleClick, finish, points, cursor, finished, reset };
}
