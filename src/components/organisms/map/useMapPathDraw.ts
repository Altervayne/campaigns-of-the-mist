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
 * The path-drawing gesture: while the path tool is armed, each left-click drops a vertex, extending a polyline
 * in level-0/world coords with a rubber-band segment from the last vertex to the cursor. Backspace pops the last
 * vertex; Enter, a double-click, or the surface's right-click (via the exposed `finish`) commits a run of >= 2
 * through `onCommit`, then clears the run. Points convert screen->world like every other gesture, so the route
 * survives zoom + tiling. A press that drags past the slop is a pan/no-op, not a click. Nothing is persisted
 * here - `onCommit` (a store `addPath`) owns that; the caller's disarm and the node key both clear the run.
 */

/** Movement (screen px) under which a press counts as a click, not a drag. */
const CLICK_SLOP_PX = 5;

/** A screen or world point. */
export interface DrawPoint {
   x: number;
   y: number;
}

interface UseMapPathDrawResult {
   onPointerDown: (event: ReactPointerEvent) => void;
   onPointerMove: (event: ReactPointerEvent) => void;
   onPointerUp: (event: ReactPointerEvent) => void;
   onDoubleClick: () => void;
   /** Commits a run of >= 2 (Enter, double-click, or a surface right-click), then clears it. */
   finish: () => void;
   /** The placed vertices (world coords), oldest first. */
   points: DrawPoint[];
   /** The live cursor (world coords) while extending the run, or `null` when idle. */
   cursor: DrawPoint | null;
}

export function useMapPathDraw(
   surfaceRef: RefObject<HTMLElement | null>,
   viewport: Viewport,
   armed: boolean,
   onCommit: (points: number[]) => void,
   snap: MapSnapController,
): UseMapPathDrawResult {
   const startScreen = useRef<DrawPoint | null>(null);
   const [points, setPoints] = useState<DrawPoint[]>([]);
   const [cursor, setCursor] = useState<DrawPoint | null>(null);

   // A tool switch away from path abandons the run. Reconciled during render (not an effect) so a re-arm always
   // starts clean, without a churn frame showing a stale line.
   const [wasArmed, setWasArmed] = useState(armed);
   if (wasArmed !== armed) {
      setWasArmed(armed);
      if (!armed && (points.length || cursor)) {
         setPoints([]);
         setCursor(null);
      }
   }

   const worldOf = useCallback((event: ReactPointerEvent): DrawPoint => {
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
      const point = snap.snap(raw.x, raw.y, viewport.zoom, event.shiftKey);
      setPoints((prev) => [...prev, point]);
      setCursor(point);
   }, [worldOf, snap, viewport.zoom]);

   const finish = useCallback(() => {
      if (points.length < 2) return;
      onCommit(points.flatMap((point) => [point.x, point.y]));
      setPoints([]);
      setCursor(null);
      snap.clearIndicator();
   }, [points, onCommit, snap]);

   const onDoubleClick = useCallback(() => {
      // The double-click's two clicks each dropped a vertex; drop the duplicate tail, then commit.
      const last = points[points.length - 1];
      const prev = points[points.length - 2];
      const run = last && prev && last.x === prev.x && last.y === prev.y ? points.slice(0, -1) : points;
      if (run.length < 2) return;
      onCommit(run.flatMap((point) => [point.x, point.y]));
      setPoints([]);
      setCursor(null);
      snap.clearIndicator();
   }, [points, onCommit, snap]);

   // Backspace pops the last vertex; Enter commits a run of >= 2. Ignored while typing.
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
