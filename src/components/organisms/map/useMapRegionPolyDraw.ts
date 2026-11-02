// -- React Imports --
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

// -- Camera Imports --
import { screenToWorld } from '@/lib/maps/mapCamera';

// -- Utils Imports --
import { isElementWindowTarget } from '@/lib/elementWindow/elementWindowDom';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapSnapController } from './useMapSnap';

/*
 * The freeform-region gesture: while the region tool's polygon kind is armed, each left-click drops a vertex,
 * extending a ring in level-0/world coords with a rubber-band segment from the last vertex to the cursor. The
 * ring closes into a polygon region on Enter, a double-click, the surface's right-click (via the exposed
 * `finish`), or a click near the first vertex - whenever it holds at least 3 vertices. Backspace pops the last
 * vertex. Points convert screen->world and snap like every other gesture. Nothing is persisted here - `onClose`
 * (a store create) owns that; the caller's disarm and the node key both clear the run.
 */

/** Movement (screen px) under which a press counts as a click, not a drag. */
const CLICK_SLOP_PX = 5;
/** Screen-px radius of the first vertex within which a click closes the ring (instead of dropping a vertex). */
const CLOSE_SCREEN_PX = 12;
/** Fewest vertices a polygon region needs to close (an open run below this is abandoned, not committed). */
const MIN_POLYGON_VERTICES = 3;

/** A screen or world point. */
export interface PolyDrawPoint {
   x: number;
   y: number;
}

interface UseMapRegionPolyDrawResult {
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerMove: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
   onDoubleClick: () => void;
   /** Closes a ring of >= 3 (Enter, double-click, or a surface right-click), then clears it. */
   finish: () => void;
   /** The placed vertices (world coords), oldest first. */
   points: PolyDrawPoint[];
   /** The live cursor (world coords) while extending the run, or `null` when idle. */
   cursor: PolyDrawPoint | null;
}

export function useMapRegionPolyDraw(
   surfaceRef: RefObject<HTMLElement | null>,
   viewport: Viewport,
   armed: boolean,
   onClose: (points: PolyDrawPoint[]) => void,
   snap: MapSnapController,
): UseMapRegionPolyDrawResult {
   const startScreen = useRef<PolyDrawPoint | null>(null);
   const [points, setPoints] = useState<PolyDrawPoint[]>([]);
   const [cursor, setCursor] = useState<PolyDrawPoint | null>(null);

   // A tool/kind switch away from freeform abandons the run. Reconciled during render (not an effect) so a
   // re-arm always starts clean, without a churn frame showing a stale ring.
   const [wasArmed, setWasArmed] = useState(armed);
   if (wasArmed !== armed) {
      setWasArmed(armed);
      if (!armed && (points.length || cursor)) {
         setPoints([]);
         setCursor(null);
      }
   }

   const worldOf = useCallback((event: ReactPointerEvent): PolyDrawPoint => {
      const rect = surfaceRef.current?.getBoundingClientRect();
      const local = { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
      return screenToWorld(local.x, local.y, { left: 0, top: 0 }, viewport);
   }, [surfaceRef, viewport]);

   const onPointerDown = useCallback((event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      startScreen.current = { x: event.clientX, y: event.clientY };
   }, []);

   const onPointerMove = useCallback((event: ReactPointerEvent) => {
      if (points.length === 0) return;
      const raw = worldOf(event);
      setCursor(snap.snap(raw.x, raw.y, viewport.zoom, event.shiftKey)); // rubber-band from the last vertex to the cursor
   }, [points.length, worldOf, snap, viewport.zoom]);

   const onPointerUp = useCallback((event: ReactPointerEvent) => {
      const origin = startScreen.current;
      startScreen.current = null;
      if (!origin) return;
      if (Math.abs(event.clientX - origin.x) >= CLICK_SLOP_PX || Math.abs(event.clientY - origin.y) >= CLICK_SLOP_PX) return; // a drag, not a click
      const raw = worldOf(event);
      // A click within the first vertex's radius closes the ring (when it already holds enough vertices).
      const first = points[0];
      if (first && points.length >= MIN_POLYGON_VERTICES) {
         const close = CLOSE_SCREEN_PX / viewport.zoom;
         if (Math.abs(raw.x - first.x) <= close && Math.abs(raw.y - first.y) <= close) {
            onClose(points);
            setPoints([]);
            setCursor(null);
            snap.clearIndicator();
            return;
         }
      }
      const point = snap.snap(raw.x, raw.y, viewport.zoom, event.shiftKey);
      setPoints((prev) => [...prev, point]);
      setCursor(point);
   }, [points, worldOf, snap, viewport.zoom, onClose]);

   const finish = useCallback(() => {
      if (points.length < MIN_POLYGON_VERTICES) return;
      onClose(points);
      setPoints([]);
      setCursor(null);
      snap.clearIndicator();
   }, [points, onClose, snap]);

   const onDoubleClick = useCallback(() => {
      // The double-click's two clicks each dropped a vertex; drop the duplicate tail, then close.
      const last = points[points.length - 1];
      const prev = points[points.length - 2];
      const run = last && prev && last.x === prev.x && last.y === prev.y ? points.slice(0, -1) : points;
      if (run.length < MIN_POLYGON_VERTICES) return;
      onClose(run);
      setPoints([]);
      setCursor(null);
      snap.clearIndicator();
   }, [points, onClose, snap]);

   // Backspace pops the last vertex; Enter closes a ring of >= 3. Ignored while typing.
   useEffect(() => {
      if (!armed) return;
      const onKey = (event: KeyboardEvent) => {
         if (isElementWindowTarget(event.target)) return;
         const el = document.activeElement as HTMLElement | null;
         if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
         if (event.key === 'Backspace') {
            event.preventDefault();
            setPoints((prev) => prev.slice(0, -1));
         } else if (event.key === 'Enter') {
            event.preventDefault();
            finish();
         }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
   }, [armed, finish]);

   return { onPointerDown, onPointerMove, onPointerUp, onDoubleClick, finish, points, cursor };
}
