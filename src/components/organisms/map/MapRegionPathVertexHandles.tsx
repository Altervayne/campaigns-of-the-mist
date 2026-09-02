// -- React Imports --
import { type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Hook Imports --
import { useMapRegionShapeVertexDrag } from './useMapRegionShapeVertexDrag';

// -- Geometry Imports --
import { closedSegmentMidpoints, vertexCount } from '@/lib/maps/mapPathEdit';
import { regionLocalToWorld } from '@/lib/maps/regionGeometry';

// -- Chrome Imports --
import { MAP_OVERLAY_CASING, MAP_OVERLAY_CORE } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapRegion } from '@/lib/types/map';

/*
 * The selected path region's per-vertex editing handles (screen-space overlay projected from the region's LOCAL
 * outline vertices through its transform, so the handles stay a constant grab size at any zoom). Mirrors the route's
 * `MapPathVertexHandles` for a CLOSED ring: each vertex is a draggable dot (left-press drags, keyboard Delete removes
 * the active one), each segment midpoint - including the closing one - carries a "+" that inserts a vertex there, and a
 * right-click clears a hand-tuned vertex's manual tangents back to auto first, deleting only once it is auto. The
 * closed area keeps at least a triangle, so the store floors deletion at three vertices.
 */

/** On-screen radius of a vertex handle's visible dot / its (larger) transparent hit target. */
const VERTEX_R = 5.5;
const VERTEX_HIT_R = 10;
/** On-screen radius of a segment midpoint's insert dot / its hit target. */
const INSERT_R = 4;
const INSERT_HIT_R = 8;

export function MapRegionPathVertexHandles({ region, viewport, suppressMenuRef }: { region: MapRegion; viewport: Viewport; suppressMenuRef: RefObject<boolean> }) {
   const { t } = useTranslation();
   const activeVertex = useMapStore((state) => state.activeVertex);
   const { insertRegionVertex, removeRegionVertex, clearRegionVertexHandle } = useMapActions();
   const onVertexPointerDown = useMapRegionShapeVertexDrag(region, viewport.zoom);

   if (region.shape.kind !== 'path') return null;
   const shape = region.shape;
   const count = vertexCount(shape.points);
   if (count < 3) return null;

   const toScreen = (lx: number, ly: number) => {
      const world = regionLocalToWorld(region.transform, { x: lx, y: ly });
      return { x: viewport.x + world.x * viewport.zoom, y: viewport.y + world.y * viewport.zoom };
   };
   const activeIndex = activeVertex?.pathId === region.id ? activeVertex.index : null;

   // Insert a vertex at a closed-ring segment midpoint (LOCAL coords) on a left click; the new vertex becomes active.
   const handleInsert = (segIndex: number, lx: number, ly: number, event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // never fall through to the region body or the surface clear-selection
      insertRegionVertex(region.id, segIndex, lx, ly);
   };

   // Right-click clears a hand-tuned vertex back to auto, else deletes it, reusing the surface's right-click-vs-
   // right-drag split: a right-drag pan sets the suppress flag, so only an intentional right-click acts.
   const handleVertexContextMenu = (index: number, event: ReactMouseEvent) => {
      event.preventDefault(); // no native menu over a handle
      event.stopPropagation();
      if (suppressMenuRef.current) return; // a right-drag pan just happened
      if (shape.handles?.[index] != null) clearRegionVertexHandle(region.id, index);
      else removeRegionVertex(region.id, index);
   };

   return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
         {/* Insert affordances at each segment midpoint, including the closing segment (drawn under the vertex dots). */}
         {closedSegmentMidpoints(shape.points).map(({ segIndex, x, y }) => {
            const p = toScreen(x, y);
            return (
               <g
                  key={`insert-${segIndex}`}
                  className="cursor-copy opacity-50 transition-opacity hover:opacity-100"
                  style={{ pointerEvents: 'all' }}
                  onPointerDown={(event) => handleInsert(segIndex, x, y, event)}
               >
                  <title>{t('MapView.path.insertVertex')}</title>
                  <circle cx={p.x} cy={p.y} r={INSERT_HIT_R} fill="transparent" />
                  <circle cx={p.x} cy={p.y} r={INSERT_R} fill={MAP_OVERLAY_CASING} stroke={MAP_OVERLAY_CORE} strokeWidth={1} pointerEvents="none" />
                  <path d={`M ${p.x - 2.2} ${p.y} h 4.4 M ${p.x} ${p.y - 2.2} v 4.4`} stroke={MAP_OVERLAY_CORE} strokeWidth={1.2} strokeLinecap="round" pointerEvents="none" />
               </g>
            );
         })}

         {/* Vertex handles: a comfortable transparent hit target under a high-contrast dot; the active one inverts. */}
         {Array.from({ length: count }, (_, index) => {
            const p = toScreen(shape.points[index * 2], shape.points[index * 2 + 1]);
            const active = index === activeIndex;
            return (
               <g
                  key={`vertex-${index}`}
                  className="cursor-grab"
                  style={{ pointerEvents: 'all' }}
                  onPointerDown={(event) => onVertexPointerDown(index, event)}
                  onContextMenu={(event) => handleVertexContextMenu(index, event)}
               >
                  <title>{t('MapView.path.editVertex')}</title>
                  <circle cx={p.x} cy={p.y} r={VERTEX_HIT_R} fill="transparent" />
                  <circle
                     cx={p.x}
                     cy={p.y}
                     r={active ? VERTEX_R + 1 : VERTEX_R}
                     fill={active ? MAP_OVERLAY_CORE : MAP_OVERLAY_CASING}
                     stroke={active ? MAP_OVERLAY_CASING : MAP_OVERLAY_CORE}
                     strokeWidth={active ? 2 : 1.5}
                     pointerEvents="none"
                  />
               </g>
            );
         })}
      </svg>
   );
}
