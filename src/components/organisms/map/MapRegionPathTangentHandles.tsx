// -- React Imports --
import { type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Hook Imports --
import { useMapRegionShapeTangentDrag, type TangentSide } from './useMapRegionShapeTangentDrag';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Geometry Imports --
import { vertexCount } from '@/lib/maps/mapPathEdit';
import { resolveTangentPointsClosed } from '@/lib/maps/mapPathSmooth';
import { regionLocalToWorld } from '@/lib/maps/regionGeometry';
import { REGION_PATH_SMOOTHNESS } from '@/lib/maps/regionAuthoring';

// -- Chrome Imports --
import { MAP_OVERLAY_CASING, MAP_OVERLAY_CORE } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapRegion } from '@/lib/types/map';

/*
 * The selected path region's bezier tangent arms (screen-space overlay projected from the region's LOCAL geometry
 * through its transform). Mirrors the route's `MapPathTangentHandles` for a CLOSED ring: only the ACTIVE vertex shows
 * its arms, and it shows both an incoming and an outgoing arm (the ring wraps, so no vertex is an endpoint); the rest
 * show only their anchor dots, so a many-vertex outline stays light. A manual (hand-tuned) arm reads at full strength;
 * an auto arm (following the fixed region smoothness) is dimmed. Dragging an arm sets that vertex's
 * manual tangent; only the arm dots take pointer events, and they sit UNDER the anchor dots so an overlapping anchor
 * grab wins (see the render order in MapImageLayer). Arms are visually smaller than anchors to stay distinct.
 */

/** On-screen radius of a tangent handle's visible dot / its (larger) transparent hit target. */
const ARM_R = 4;
const ARM_HIT_R = 9;

export function MapRegionPathTangentHandles({ region, viewport }: { region: MapRegion; viewport: Viewport }) {
   const { t } = useTranslation();
   const onArmPointerDown = useMapRegionShapeTangentDrag(region, viewport.zoom);
   const activeVertex = useMapStore((s) => s.activeVertex);
   const activeIndex = activeVertex?.pathId === region.id ? activeVertex.index : null;

   if (region.shape.kind !== 'path') return null;
   const shape = region.shape;
   const count = vertexCount(shape.points);
   if (count < 3) return null;

   const toScreen = (lx: number, ly: number) => {
      const world = regionLocalToWorld(region.transform, { x: lx, y: ly });
      return { x: viewport.x + world.x * viewport.zoom, y: viewport.y + world.y * viewport.zoom };
   };
   const tangents = resolveTangentPointsClosed(shape.points, REGION_PATH_SMOOTHNESS, shape.handles);

   const arm = (index: number, side: TangentSide, control: { x: number; y: number }) => {
      const anchor = toScreen(shape.points[index * 2], shape.points[index * 2 + 1]);
      const tip = toScreen(control.x, control.y);
      const manual = shape.handles?.[index] != null;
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
                  {arm(index, 'out', tangent.out)}
                  {arm(index, 'in', tangent.in)}
               </g>
            ) : null,
         )}
      </svg>
   );
}
