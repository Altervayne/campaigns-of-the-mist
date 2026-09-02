// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Hook Imports --
import { useMapSnap } from './useMapSnap';

// -- Geometry Imports --
import { moveVertex, vertexAt } from '@/lib/maps/mapPathEdit';

/*
 * The endpoint/radius drag gesture for a selected measurement's handles: a left press on a handle, past the slop,
 * drags that one stored point - screen delta / zoom applied from the point's position at press, the flat pair
 * array rebuilt with only that point replaced, optimistic in-memory via `moveMeasurement`, persisted once on
 * release via `commitMeasurements` (no per-move IndexedDB write). A press with no drag is a no-op (the measurement
 * is already selected). Mirrors the route vertex-drag; pan gestures (right/middle/Space-Alt) never reach here.
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

export function useMeasurementHandleDrag(measurementId: string, points: number[], zoom: number): (pointIndex: number, event: ReactPointerEvent) => void {
   const { moveMeasurement, commitMeasurements } = useMapActions();
   const snap = useMapSnap();
   const dragRef = useRef<{ startX: number; startY: number; startWX: number; startWY: number; base: number[]; index: number; moved: boolean } | null>(null);

   return (pointIndex, event) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // the handle owns this press; never fall through to the shape body or the surface
      const start = vertexAt(points, pointIndex);
      if (!start) return;
      // Snapshot the snap targets, excluding this measurement (mid-reshape, its own geometry is not a target).
      snap.begin(measurementId);
      dragRef.current = { startX: event.clientX, startY: event.clientY, startWX: start.x, startWY: start.y, base: points.slice(), index: pointIndex, moved: false };
      const onMove = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         // Screen delta -> world delta (divide by zoom) from the point's position at start, then snap.
         const world = snap.snap(drag.startWX + (moveEvent.clientX - drag.startX) / zoom, drag.startWY + (moveEvent.clientY - drag.startY) / zoom, zoom, moveEvent.shiftKey);
         moveMeasurement(measurementId, moveVertex(drag.base, drag.index, world.x, world.y));
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         snap.end();
         if (drag?.moved) commitMeasurements();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   };
}
