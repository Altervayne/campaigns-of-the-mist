// -- React Imports --
import { memo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { MapPathVertexHandles } from './MapPathVertexHandles';
import { MapPathTangentHandles } from './MapPathTangentHandles';

// -- Scale Imports --
import { formatDistance, polylineLength, worldLengthToUnits } from '@/lib/maps/mapScale';

// -- Geometry Imports --
import { pathD } from '@/lib/maps/mapPathSmooth';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST, MAP_OVERLAY_CASING, MAP_OVERLAY_CORE } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapPath, MapPathLineStyle, MapScale } from '@/lib/types/map';

/*
 * The saved-paths overlay: the node's routes drawn in the world layer (a screen-space SVG wrapping a
 * world-transformed `<g>`, so geometry rides the map while `non-scaling-stroke` keeps every line crisp at any
 * zoom). Each route is a white casing under a core in the path's own colour (falling back to the map accent),
 * honouring its width, line style, and smoothness. In the select tool a fat transparent hit-stroke makes the
 * thin line selectable; a click selects, and a press-drag on the selected route moves it (screen delta / zoom).
 * The selected or hovered route shows a derived-distance chip at its midpoint (real units under the node's
 * scale, pixels when uncalibrated). The selected route also gets per-vertex editing handles. Inert while a
 * creation/measure/calibrate/assemble tool is armed.
 */

/** Screen-px floor for the transparent hit-stroke under each route (constant via `non-scaling-stroke`). */
const HIT_WIDTH = 16;
/** Screen-px the white casing adds over the core width (a halo on each side). */
const CASING_EXTRA = 3;
/** Screen-px the selection glow adds over the casing. */
const GLOW_EXTRA = 5;
/** Screen-px the core thickens by while selected. */
const SELECTED_CORE_EXTRA = 2;
/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

/** The `strokeDasharray` for a line style at a given width (round caps make dotted read as dots). */
function pathDash(lineStyle: MapPathLineStyle, width: number): string | undefined {
   if (lineStyle === 'dashed') return `${width * 3} ${width * 2}`;
   if (lineStyle === 'dotted') return `0 ${width * 1.8}`;
   return undefined;
}

export const MapPathsLayer = memo(function MapPathsLayer({ viewport, interactive, editable, scale, chromeScale, suppressMenuRef }: { viewport: Viewport; interactive: boolean; editable: boolean; scale?: MapScale; chromeScale: number; suppressMenuRef: RefObject<boolean> }) {
   const { t } = useTranslation();
   const paths = useMapStore((state) => state.map?.paths);
   const selectedPathId = useMapStore((state) => state.selectedPathId);
   const { selectPath, movePath, commitPaths } = useMapActions();
   const [hoveredId, setHoveredId] = useState<string | null>(null);
   const dragRef = useRef<{ startX: number; startY: number; points: number[]; moved: boolean } | null>(null);

   if (!paths || paths.length === 0) return null;

   // The route whose distance chip shows: the selected one, else the hovered one. A route with its length
   // toggled off never shows the chip.
   const chipId = selectedPathId ?? (interactive ? hoveredId : null);
   const chipCandidate = chipId ? paths.find((path) => path.id === chipId) : undefined;
   const chipPath = chipCandidate?.showLength === false ? undefined : chipCandidate;
   // The selected route gets per-vertex editing handles (Edit's select tool only; View reads a selection without them).
   const editPath = interactive && editable && selectedPathId ? paths.find((path) => path.id === selectedPathId) : undefined;

   // A press on the selected route's hit-line: a drag past the slop moves it, a plain press selects it.
   const handlePointerDown = (path: MapPath, event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // never fall through to the surface's clear-selection
      const selected = path.id === selectedPathId;
      dragRef.current = { startX: event.clientX, startY: event.clientY, points: path.points.slice(), moved: false };
      const onMove = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag || !selected || !editable) return; // only the selected route moves (Edit only); an unselected one just selects
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         // Screen delta -> world delta (divide by zoom); apply to every vertex from the route at drag start.
         const dx = (moveEvent.clientX - drag.startX) / viewport.zoom;
         const dy = (moveEvent.clientY - drag.startY) / viewport.zoom;
         movePath(path.id, drag.points.map((value, index) => (index % 2 === 0 ? value + dx : value + dy)));
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         if (!drag) return;
         if (drag.moved) commitPaths();
         else selectPath(path.id);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   };

   return (
      <div className="pointer-events-none absolute inset-0 z-20 text-ring">
         <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <g transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`}>
               {paths.map((path) => {
                  const d = pathD(path.points, path.smoothness, path.handles);
                  if (!d) return null;
                  const selected = path.id === selectedPathId;
                  const dash = pathDash(path.lineStyle, path.width);
                  const casingWidth = path.width + CASING_EXTRA;
                  const coreWidth = selected ? path.width + SELECTED_CORE_EXTRA : path.width;
                  return (
                     <g key={path.id}>
                        {/* Selection glow: a wide ring-tinted halo under the casing (solid, so selection reads at any style). */}
                        {selected ? (
                           <path d={d} fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={casingWidth + GLOW_EXTRA} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                        ) : null}
                        {/* Casing: a white halo so the route reads over dark imagery; follows the line style. */}
                        <path d={d} fill="none" stroke={MAP_OVERLAY_CASING} strokeWidth={casingWidth} strokeDasharray={dash} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                        {/* Core: the route's own colour (map accent when unset). */}
                        <path d={d} fill="none" stroke={path.color ?? MAP_OVERLAY_CORE} strokeWidth={coreWidth} strokeDasharray={dash} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                        {/* Hit-stroke: a fat transparent line making the thin route selectable + draggable in the select tool. */}
                        {interactive ? (
                           <path
                              d={d}
                              fill="none"
                              stroke="transparent"
                              strokeWidth={Math.max(HIT_WIDTH, path.width + 8)}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              vectorEffect="non-scaling-stroke"
                              style={{ pointerEvents: 'stroke', cursor: selected ? 'move' : 'pointer' }}
                              onPointerDown={(event) => handlePointerDown(path, event)}
                              onPointerEnter={() => setHoveredId(path.id)}
                              onPointerLeave={() => setHoveredId((current) => (current === path.id ? null : current))}
                           />
                        ) : null}
                     </g>
                  );
               })}
            </g>
         </svg>

         {chipPath ? <PathDistanceChip path={chipPath} viewport={viewport} scale={scale} chromeScale={chromeScale} pixelsLabel={t('MapView.measure.pixelsLabel')} /> : null}

         {/* Tangent arms under the anchor dots, so an overlapping anchor grab wins over an arm grab. */}
         {editPath ? <MapPathTangentHandles path={editPath} viewport={viewport} /> : null}
         {editPath ? <MapPathVertexHandles path={editPath} viewport={viewport} suppressMenuRef={suppressMenuRef} /> : null}
      </div>
   );
});

/** A subtle frosted chip showing a route's derived distance at its midpoint. */
function PathDistanceChip({ path, viewport, scale, chromeScale, pixelsLabel }: { path: MapPath; viewport: Viewport; scale?: MapScale; chromeScale: number; pixelsLabel: string }) {
   const anchor = midpointOf(path.points);
   if (!anchor) return null;
   const px = polylineLength(path.points);
   const text = scale ? formatDistance(worldLengthToUnits(px, scale), scale.unit) : `${Math.round(px)} ${pixelsLabel}`;
   const left = viewport.x + anchor.x * viewport.zoom;
   const top = viewport.y + anchor.y * viewport.zoom;
   return (
      <span
         className={cn('absolute rounded px-1 py-0.5 text-[10px] tabular-nums text-foreground', MAP_FROST)}
         // Scale about the midpoint anchor (size only; the chip stays centered on the route).
         style={{ left, top, transform: `translate(-50%, -50%) scale(${chromeScale})` }}
      >
         {text}
      </span>
   );
}

/** The midpoint of a route's middle segment (world coords), or `null` when there are no segments. */
function midpointOf(points: number[]): { x: number; y: number } | null {
   const count = Math.floor(points.length / 2);
   if (count < 2) return null;
   const seg = Math.floor((count - 1) / 2);
   const ax = points[seg * 2];
   const ay = points[seg * 2 + 1];
   const bx = points[seg * 2 + 2];
   const by = points[seg * 2 + 3];
   return { x: (ax + bx) / 2, y: (ay + by) / 2 };
}
