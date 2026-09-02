// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Geometry Imports --
import { applyBoxToTransform, regionOrientedBox, rotateBoxAboutCenter, scaleBoxFromHandle, type OrientedBox, type ScaleHandleId } from '@/lib/maps/regionTransform';

// -- Type Imports --
import type { HandleId } from '@/lib/drawing/strokeHandles';
import type { MapRegion } from '@/lib/types/map';
import type { Vec2 } from '@/lib/geometry/vector';

/*
 * The gizmo drag gesture for the selected region's scale/rotate handles: a left press on a grip captures the
 * box + region at press, then each move folds the pointer into a new box (scale from the opposite side, or
 * rotate about the center) and previews the resulting transform in memory; the release persists it as ONE
 * undoable command. Shift constrains (corner aspect lock / rotate 15deg snap). The box math is captured once
 * at press so a live optimistic re-render never drifts the drag. Pan gestures never reach here (the surface's
 * capture layer owns right/middle/Space-Alt and beats this grip handler).
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 3;

export function useMapRegionTransformDrag(region: MapRegion, clientToWorld: (clientX: number, clientY: number) => Vec2): (handle: HandleId, event: ReactPointerEvent) => void {
   const { previewRegionTransform, commitRegionTransform } = useMapActions();
   const dragRef = useRef<{ id: string; handle: HandleId; box: OrientedBox; grab: Vec2; startX: number; startY: number; moved: boolean } | null>(null);

   return (handle, event) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // the grip owns this press; never fall through to the region body or the surface
      dragRef.current = {
         id: region.id,
         handle,
         box: regionOrientedBox(region),
         grab: clientToWorld(event.clientX, event.clientY),
         startX: event.clientX,
         startY: event.clientY,
         moved: false,
      };
      const onMove = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         const cur = clientToWorld(moveEvent.clientX, moveEvent.clientY);
         const opts = { shiftKey: moveEvent.shiftKey };
         const next = drag.handle === 'rotate'
            ? rotateBoxAboutCenter(drag.box, drag.grab, cur, opts)
            : scaleBoxFromHandle(drag.box, drag.handle as ScaleHandleId, drag.grab, cur, opts);
         previewRegionTransform(drag.id, applyBoxToTransform(region, next));
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         if (drag?.moved) commitRegionTransform(drag.id);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   };
}
