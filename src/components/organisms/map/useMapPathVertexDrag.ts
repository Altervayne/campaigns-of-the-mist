// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Hook Imports --
import { useMapSnap } from './useMapSnap';

// -- Geometry Imports --
import { vertexAt } from '@/lib/maps/mapPathEdit';

/*
 * The vertex-drag gesture for a selected route's handles: a left press on a handle makes that vertex active
 * (so keyboard delete targets it) and, past the slop, drags it - screen delta / zoom applied from the vertex's
 * position at press, optimistic in-memory via `movePathVertex`, persisted once on release via `commitPaths`
 * (no per-move IndexedDB write). A press with no drag just leaves the vertex active. Mirrors the region/pin
 * press-vs-drag pattern; pan gestures (right/middle/Space-Alt) never reach here.
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

export function useMapPathVertexDrag(pathId: string, points: number[], zoom: number): (index: number, event: ReactPointerEvent) => void {
   const { movePathVertex, commitPaths, setActiveVertex } = useMapActions();
   const snap = useMapSnap();
   const dragRef = useRef<{ startX: number; startY: number; startWX: number; startWY: number; index: number; moved: boolean } | null>(null);

   return (index, event) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // the handle owns this press; never fall through to the path body or the surface
      const start = vertexAt(points, index);
      if (!start) return;
      setActiveVertex({ pathId, index });
      // Snapshot the snap targets, excluding this path (mid-reshape, its own geometry is not a target).
      snap.begin(pathId);
      dragRef.current = { startX: event.clientX, startY: event.clientY, startWX: start.x, startWY: start.y, index, moved: false };
      const onMove = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         // Screen delta -> world delta (divide by zoom); apply from the vertex's position at drag start, then snap.
         const world = snap.snap(drag.startWX + (moveEvent.clientX - drag.startX) / zoom, drag.startWY + (moveEvent.clientY - drag.startY) / zoom, zoom, moveEvent.shiftKey);
         movePathVertex(pathId, drag.index, world.x, world.y);
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         snap.end();
         if (drag?.moved) commitPaths();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   };
}
