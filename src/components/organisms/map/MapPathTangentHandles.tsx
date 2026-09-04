// -- React Imports --
import { type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Hook Imports --
import { useMapPathTangentDrag, type TangentSide } from './useMapPathTangentDrag';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Geometry Imports --
import { vertexCount } from '@/lib/maps/mapPathEdit';
import { resolveTangentPoints } from '@/lib/maps/mapPathSmooth';

// -- Chrome Imports --
import { MAP_OVERLAY_CASING, MAP_OVERLAY_CORE } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapPath } from '@/lib/types/map';

/*
 * The selected route's bezier tangent arms (screen-space overlay projected from the world points, so a handle
 * stays a constant grab size at any zoom). Only the ACTIVE vertex shows its arms - a small round handle on a thin
 * stalk at each of its tangents (the outgoing arm on every vertex but the last, the incoming arm on every vertex
 * but the first); the rest show only their anchor dots, so a many-vertex route stays light.
 * A manual (hand-tuned) arm reads at full strength; an auto arm (still following the smoothness slider) is dimmed,
 * so it hints where the curve heads without competing with the anchors. Dragging an arm sets that vertex's manual
 * tangent; only the arm dots take pointer events, and they sit UNDER the anchor dots so an overlapping anchor grab
 * wins (see MapPathsLayer's render order). Arms are visually smaller than anchors to stay distinct.
 */

/** On-screen radius of a tangent handle's visible dot / its (larger) transparent hit target. */
const ARM_R = 4;
const ARM_HIT_R = 9;

export function MapPathTangentHandles({ path, viewport }: { path: MapPath; viewport: Viewport }) {
   const { t } = useTranslation();
   const onArmPointerDown = useMapPathTangentDrag(path.id, path.points, path.smoothness, path.handles, viewport.zoom);
   const activeVertex = useMapStore((s) => s.activeVertex);
   const activeIndex = activeVertex?.pathId === path.id ? activeVertex.index : null;

   const count = vertexCount(path.points);
   if (count < 2) return null;

   const toScreen = (wx: number, wy: number) => ({ x: viewport.x + wx * viewport.zoom, y: viewport.y + wy * viewport.zoom });
   const tangents = resolveTangentPoints(path.points, path.smoothness, path.handles);

   const arm = (index: number, side: TangentSide, control: { x: number; y: number }) => {
      const anchor = toScreen(path.points[index * 2], path.points[index * 2 + 1]);
      const tip = toScreen(control.x, control.y);
      const manual = path.handles?.[index] != null;
      return (
         <g
            key={`${side}-${index}`}
            className="cursor-grab"
            style={{ pointerEvents: 'all', opacity: manual ? 1 : 0.55 }}
            onPointerDown={(event: ReactPointerEvent) => onArmPointerDown(index, side, event)}
         >
            <title>{t('MapView.path.curveHandle')}</title>
            {/* Stalk: a thin casing-cored line from the anchor to the control point (inert; the dot is the target). */}
            <line x1={anchor.x} y1={anchor.y} x2={tip.x} y2={tip.y} stroke={MAP_OVERLAY_CASING} strokeWidth={2} pointerEvents="none" />
            <line x1={anchor.x} y1={anchor.y} x2={tip.x} y2={tip.y} stroke={MAP_OVERLAY_CORE} strokeWidth={1} pointerEvents="none" />
            <circle cx={tip.x} cy={tip.y} r={ARM_HIT_R} fill="transparent" />
            <circle cx={tip.x} cy={tip.y} r={ARM_R} fill={MAP_OVERLAY_CASING} stroke={MAP_OVERLAY_CORE} strokeWidth={1.5} pointerEvents="none" />
         </g>
      );
   };

   return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
         {tangents.map((tangent, index) =>
            index === activeIndex ? (
               <g key={`tangent-${index}`}>
                  {index < count - 1 ? arm(index, 'out', tangent.out) : null}
                  {index > 0 ? arm(index, 'in', tangent.in) : null}
               </g>
            ) : null,
         )}
      </svg>
   );
}
