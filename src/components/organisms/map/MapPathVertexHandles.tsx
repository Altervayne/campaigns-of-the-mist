// -- React Imports --
import { type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Hook Imports --
import { useMapPathVertexDrag } from './useMapPathVertexDrag';

// -- Geometry Imports --
import { segmentMidpoints, vertexCount } from '@/lib/maps/mapPathEdit';

// -- Chrome Imports --
import { MAP_OVERLAY_CASING, MAP_OVERLAY_CORE } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapPath } from '@/lib/types/map';

/*
 * The selected route's per-vertex editing handles (screen-space overlay projected from the world points, so the
 * handles stay a constant grab size at any zoom, on top of the path's own hit-line). Each vertex is a draggable
 * dot (left-press drags via `useMapPathVertexDrag`, keyboard Delete removes the active one). Right-click clears a
 * hand-tuned vertex's manual tangents back to auto first, and only deletes the vertex once it is auto - so an
 * untouched route (no manual handles) still deletes on the first right-click, exactly as before. Each segment
 * midpoint carries a subtle "+" that inserts a vertex there. Only the vertex/insert dots take pointer events, so a
 * press on the path body between them still falls through to the whole-path move.
 */

/** On-screen radius of a vertex handle's visible dot / its (larger) transparent hit target. */
const VERTEX_R = 5.5;
const VERTEX_HIT_R = 10;
/** On-screen radius of a segment midpoint's insert dot / its hit target. */
const INSERT_R = 4;
const INSERT_HIT_R = 8;

export function MapPathVertexHandles({ path, viewport, suppressMenuRef }: { path: MapPath; viewport: Viewport; suppressMenuRef: RefObject<boolean> }) {
   const { t } = useTranslation();
   const activeVertex = useMapStore((state) => state.activeVertex);
   const { insertPathVertex, deletePathVertex, clearPathVertexHandle } = useMapActions();
   const onVertexPointerDown = useMapPathVertexDrag(path.id, path.points, viewport.zoom);

   const count = vertexCount(path.points);
   if (count < 2) return null;

   const toScreen = (wx: number, wy: number) => ({ x: viewport.x + wx * viewport.zoom, y: viewport.y + wy * viewport.zoom });
   const activeIndex = activeVertex?.pathId === path.id ? activeVertex.index : null;

   // Insert a vertex at a segment's midpoint (world coords) on a left click; the new vertex becomes active.
   const handleInsert = (segIndex: number, mx: number, my: number, event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // never fall through to the path body or the surface clear-selection
      insertPathVertex(path.id, segIndex, mx, my);
   };

   // Right-click clears a hand-tuned vertex back to auto, else deletes it, reusing the surface's right-click-vs-
   // right-drag split: a right-drag pan sets the suppress flag, so only an intentional right-click acts.
   const handleVertexContextMenu = (index: number, event: ReactMouseEvent) => {
      event.preventDefault(); // no native menu over a handle
      event.stopPropagation();
      if (suppressMenuRef.current) return; // a right-drag pan just happened
      if (path.handles?.[index] != null) void clearPathVertexHandle(path.id, index);
      else deletePathVertex(path.id, index);
   };

   return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
         {/* Insert affordances at each segment midpoint (drawn under the vertex dots). */}
         {segmentMidpoints(path.points).map(({ segIndex, x, y }) => {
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
            const p = toScreen(path.points[index * 2], path.points[index * 2 + 1]);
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
