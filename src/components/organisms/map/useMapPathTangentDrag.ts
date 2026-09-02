// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Geometry Imports --
import { vertexAt } from '@/lib/maps/mapPathEdit';
import { resolveTangentOffsets } from '@/lib/maps/mapPathSmooth';

// -- Type Imports --
import type { MapPathHandle } from '@/lib/types/map';

/*
 * The tangent-arm drag gesture for a selected route's per-vertex handles: a left press on an arm makes that vertex
 * active and, past the slop, sets its manual tangent - screen delta / zoom applied from the arm's control point at
 * press, optimistic in-memory via `setPathVertexHandle`, persisted once on release via `commitPaths`. Dragging
 * seeds BOTH tangents from the vertex's current (auto-or-manual) values, so an auto vertex converts without a jump.
 * By default the arms stay symmetric (a smooth anchor: the opposite arm mirrors); holding Alt during the drag
 * breaks symmetry (independent in/out = a corner). Mirrors the vertex-drag hook; pan gestures never reach here.
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

/** Which arm of a vertex is being dragged. */
export type TangentSide = 'in' | 'out';

export function useMapPathTangentDrag(
   pathId: string,
   points: number[],
   smoothness: number,
   handles: (MapPathHandle | null)[] | undefined,
   zoom: number,
): (index: number, side: TangentSide, event: ReactPointerEvent) => void {
   const { setPathVertexHandle, commitPaths, setActiveVertex } = useMapActions();
   const dragRef = useRef<{ startX: number; startY: number; seedIn: [number, number]; seedOut: [number, number]; index: number; side: TangentSide; moved: boolean } | null>(null);

   return (index, side, event) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // the arm owns this press; never fall through to the anchor, path body, or surface
      if (!vertexAt(points, index)) return;
      setActiveVertex({ pathId, index });
      // Seed from the vertex's current resolved tangents, so Alt-break keeps the other arm put and an auto vertex
      // converts to manual from exactly where its curve already points.
      const seed = resolveTangentOffsets(points, smoothness, handles, index);
      dragRef.current = {
         startX: event.clientX,
         startY: event.clientY,
         seedIn: [seed.in.x, seed.in.y],
         seedOut: [seed.out.x, seed.out.y],
         index,
         side,
         moved: false,
      };
      const onMove = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         const base = drag.side === 'out' ? drag.seedOut : drag.seedIn;
         // The dragged arm's new offset: its control point at press + the screen delta in world units.
         const dragged: [number, number] = [base[0] + (moveEvent.clientX - drag.startX) / zoom, base[1] + (moveEvent.clientY - drag.startY) / zoom];
         const mirror: [number, number] = [-dragged[0], -dragged[1]];
         let handle: MapPathHandle;
         if (drag.side === 'out') {
            handle = { out: dragged, in: moveEvent.altKey ? drag.seedIn : mirror };
         } else {
            handle = { in: dragged, out: moveEvent.altKey ? drag.seedOut : mirror };
         }
         setPathVertexHandle(pathId, drag.index, handle);
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         if (drag?.moved) commitPaths();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   };
}
