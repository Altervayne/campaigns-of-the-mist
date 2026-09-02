// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Geometry Imports --
import { vertexAt } from '@/lib/maps/mapPathEdit';
import { resolveTangentOffsetsClosed } from '@/lib/maps/mapPathSmooth';
import { regionLocalToWorld, regionWorldToLocal } from '@/lib/maps/regionGeometry';
import { REGION_PATH_SMOOTHNESS } from '@/lib/maps/regionAuthoring';

// -- Type Imports --
import type { MapPathHandle, MapRegion, RegionTransform } from '@/lib/types/map';

/*
 * The tangent-arm drag gesture for a selected path region's outline handles. Mirrors the route's
 * `useMapPathTangentDrag`, but a region path stores its geometry in LOCAL space under the region transform: a
 * dragged control point is projected local -> world at press, tracked in world by the screen delta, then unprojected
 * back to a LOCAL tangent offset around its anchor. Optimistic in-memory via `setRegionVertexHandle`, persisted once
 * on release via `commitRegionShape`. Both arms stay symmetric by default (a smooth anchor); holding Alt breaks
 * symmetry (a corner). Tangents resolve cyclically (a closed ring). Pan gestures never reach here.
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

/** Which arm of a vertex is being dragged. */
export type TangentSide = 'in' | 'out';

export function useMapRegionShapeTangentDrag(region: MapRegion, zoom: number): (index: number, side: TangentSide, event: ReactPointerEvent) => void {
   const { setRegionVertexHandle, commitRegionShape, setActiveVertex } = useMapActions();
   const dragRef = useRef<{ startX: number; startY: number; anchor: { x: number; y: number }; transform: RegionTransform; seedIn: [number, number]; seedOut: [number, number]; ctrlWX: number; ctrlWY: number; index: number; side: TangentSide; moved: boolean } | null>(null);

   return (index, side, event) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // the arm owns this press; never fall through to the anchor, region body, or surface
      if (region.shape.kind !== 'path') return;
      const anchor = vertexAt(region.shape.points, index);
      if (!anchor) return;
      setActiveVertex({ pathId: region.id, index });
      // Seed from the vertex's current resolved tangents (local offsets), so Alt-break keeps the other arm put and an
      // auto vertex converts to manual from exactly where its curve already points.
      const seed = resolveTangentOffsetsClosed(region.shape.points, REGION_PATH_SMOOTHNESS, region.shape.handles, index);
      const seedControl = side === 'out' ? seed.out : seed.in;
      const ctrlWorld = regionLocalToWorld(region.transform, { x: anchor.x + seedControl.x, y: anchor.y + seedControl.y });
      dragRef.current = {
         startX: event.clientX,
         startY: event.clientY,
         anchor,
         transform: region.transform,
         seedIn: [seed.in.x, seed.in.y],
         seedOut: [seed.out.x, seed.out.y],
         ctrlWX: ctrlWorld.x,
         ctrlWY: ctrlWorld.y,
         index,
         side,
         moved: false,
      };
      const onMove = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         // The dragged control's world position at press + the screen delta, unprojected to a LOCAL offset from the anchor.
         const world = { x: drag.ctrlWX + (moveEvent.clientX - drag.startX) / zoom, y: drag.ctrlWY + (moveEvent.clientY - drag.startY) / zoom };
         const controlLocal = regionWorldToLocal(drag.transform, world);
         const dragged: [number, number] = [controlLocal.x - drag.anchor.x, controlLocal.y - drag.anchor.y];
         const mirror: [number, number] = [-dragged[0], -dragged[1]];
         const handle: MapPathHandle = drag.side === 'out'
            ? { out: dragged, in: moveEvent.altKey ? drag.seedIn : mirror }
            : { in: dragged, out: moveEvent.altKey ? drag.seedOut : mirror };
         setRegionVertexHandle(region.id, drag.index, handle);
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
