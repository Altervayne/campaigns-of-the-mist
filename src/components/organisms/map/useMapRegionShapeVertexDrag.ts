// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Geometry Imports --
import { vertexAt } from '@/lib/maps/mapPathEdit';
import { regionLocalToWorld, regionWorldToLocal } from '@/lib/maps/regionGeometry';

// -- Type Imports --
import type { MapRegion, RegionTransform } from '@/lib/types/map';

/*
 * The vertex-drag gesture for a selected path region's outline handles. Mirrors the route's `useMapPathVertexDrag`,
 * but a region path stores its vertices in LOCAL space under the region transform, so a screen delta is folded through
 * that transform: the vertex's world position at press + the world delta, unprojected back to local. Optimistic
 * in-memory via `moveRegionVertex`, persisted once on release via `commitRegionShape` (one undo step per drag). A
 * press with no drag just leaves the vertex active. Pan gestures (right/middle/Space-Alt) never reach here.
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

export function useMapRegionShapeVertexDrag(region: MapRegion, zoom: number): (index: number, event: ReactPointerEvent) => void {
   const { moveRegionVertex, commitRegionShape, setActiveVertex } = useMapActions();
   const dragRef = useRef<{ startX: number; startY: number; startWX: number; startWY: number; transform: RegionTransform; index: number; moved: boolean } | null>(null);

   return (index, event) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // the handle owns this press; never fall through to the region body or the surface
      if (region.shape.kind !== 'path') return;
      const local = vertexAt(region.shape.points, index);
      if (!local) return;
      setActiveVertex({ pathId: region.id, index });
      const start = regionLocalToWorld(region.transform, local);
      dragRef.current = { startX: event.clientX, startY: event.clientY, startWX: start.x, startWY: start.y, transform: region.transform, index, moved: false };
      const onMove = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         // World position from the vertex's world start + the screen delta / zoom, then unproject back to local.
         const world = { x: drag.startWX + (moveEvent.clientX - drag.startX) / zoom, y: drag.startWY + (moveEvent.clientY - drag.startY) / zoom };
         const next = regionWorldToLocal(drag.transform, world);
         moveRegionVertex(region.id, drag.index, next.x, next.y);
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         if (drag?.moved) commitRegionShape(region.id);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   };
}
