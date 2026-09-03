// -- React Imports --
import { memo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { MapMeasurementHandles } from './MapMeasurementHandles';

// -- Scale Imports --
import { circleArea, formatArea, formatDistance, polylineLength, worldAreaToUnits, worldLengthToUnits } from '@/lib/maps/mapScale';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST, MAP_OVERLAY_CASING, MAP_OVERLAY_CORE, MAP_OVERLAY_CORE_WIDTH } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapMeasurement, MapScale } from '@/lib/types/map';

/*
 * The saved-measurements overlay: the node's rulers + compasses drawn in the world layer (a screen-space SVG
 * wrapping a world-transformed `<g>`, so geometry rides the map while `non-scaling-stroke` keeps each line crisp
 * at any zoom), with endpoint/center dots and reading chips projected as upright screen-space HTML. A ruler is a
 * segment reading a distance; a compass is a circle reading its radius + enclosed area (both derived from the
 * node's scale, pixels when uncalibrated). Each core draws in the measurement's own colour (map accent when
 * unset) over a white casing. In the select tool a fat transparent hit-stroke makes the thin shape selectable; a
 * click selects, and a press-drag on the selected shape moves the whole thing (screen delta / zoom). The selected
 * measurement also gets edit handles (a ruler's endpoints, a compass's radius edge). The selected or hovered
 * measurement shows its chips; selection reads as a brighter, thicker core with a ring glow. The whole layer
 * hides when `measurementsVisible` is off, and is inert while a creation/calibrate/path/assemble tool is armed.
 */

/** Screen-px floor for the transparent hit-stroke under each shape (constant via `non-scaling-stroke`). */
const HIT_WIDTH = 16;
/** Screen-px the white casing adds over the core width (a halo on each side). */
const CASING_EXTRA = 3;
/** Screen-px the selection glow adds over the casing. */
const GLOW_EXTRA = 5;
/** Screen-px the core thickens by while selected. */
const SELECTED_CORE_EXTRA = 2;
/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

/** The two stored points of a measurement: A/B for a ruler, center/edge for a compass. */
function pointsOf(measurement: MapMeasurement): { ax: number; ay: number; bx: number; by: number } {
   const [ax, ay, bx, by] = measurement.points;
   return { ax, ay, bx, by };
}

export const MapMeasurementsLayer = memo(function MapMeasurementsLayer({ viewport, interactive, editable, scale, chromeScale }: { viewport: Viewport; interactive: boolean; editable: boolean; scale?: MapScale; chromeScale: number }) {
   const { t } = useTranslation();
   const measurements = useMapStore((state) => state.map?.measurements);
   const visible = useMapStore((state) => state.measurementsVisible);
   const selectedId = useMapStore((state) => state.selectedMeasurementId);
   const { selectMeasurement, moveMeasurement, commitMeasurements } = useMapActions();
   const [hoveredId, setHoveredId] = useState<string | null>(null);
   const dragRef = useRef<{ startX: number; startY: number; points: number[]; moved: boolean } | null>(null);

   if (!measurements || measurements.length === 0 || !visible) return null;

   // The measurement whose chips show: the selected one, else the hovered one (select tool only).
   const chipId = selectedId ?? (interactive ? hoveredId : null);
   const chipMeasurement = chipId ? measurements.find((entry) => entry.id === chipId) : undefined;
   // The selected measurement gets edit handles (Edit's select tool only; View reads a selection without them).
   const editMeasurement = interactive && editable && selectedId ? measurements.find((entry) => entry.id === selectedId) : undefined;

   const toScreen = (wx: number, wy: number) => ({ x: viewport.x + wx * viewport.zoom, y: viewport.y + wy * viewport.zoom });

   // A press on a measurement's hit target: a drag past the slop moves it, a plain press selects it.
   const handlePointerDown = (measurement: MapMeasurement, event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // never fall through to the surface's clear-selection
      const selected = measurement.id === selectedId;
      dragRef.current = { startX: event.clientX, startY: event.clientY, points: measurement.points.slice(), moved: false };
      const onMove = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag || !selected || !editable) return; // only the selected measurement moves (Edit only); an unselected one just selects
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         // Screen delta -> world delta (divide by zoom); apply to both stored points.
         const dx = (moveEvent.clientX - drag.startX) / viewport.zoom;
         const dy = (moveEvent.clientY - drag.startY) / viewport.zoom;
         moveMeasurement(measurement.id, drag.points.map((value, index) => (index % 2 === 0 ? value + dx : value + dy)));
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         if (!drag) return;
         if (drag.moved) commitMeasurements();
         else selectMeasurement(measurement.id);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   };

   return (
      <div className="pointer-events-none absolute inset-0 z-20 text-ring">
         <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <g transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`}>
               {measurements.map((measurement) => {
                  const { ax, ay, bx, by } = pointsOf(measurement);
                  const selected = measurement.id === selectedId;
                  const core = measurement.color ?? MAP_OVERLAY_CORE;
                  const casingWidth = MAP_OVERLAY_CORE_WIDTH + CASING_EXTRA;
                  const coreWidth = selected ? MAP_OVERLAY_CORE_WIDTH + SELECTED_CORE_EXTRA : MAP_OVERLAY_CORE_WIDTH;
                  const isRuler = measurement.kind === 'ruler';
                  const radius = Math.hypot(bx - ax, by - ay); // world radius for a compass

                  const shape = (stroke: string, width: number, extra?: { opacity?: number; pointer?: boolean }) =>
                     isRuler ? (
                        <line
                           x1={ax}
                           y1={ay}
                           x2={bx}
                           y2={by}
                           fill="none"
                           stroke={stroke}
                           strokeOpacity={extra?.opacity}
                           strokeWidth={width}
                           strokeLinecap="round"
                           vectorEffect="non-scaling-stroke"
                           style={extra?.pointer ? { pointerEvents: 'stroke', cursor: selected ? 'move' : 'pointer' } : undefined}
                           pointerEvents={extra?.pointer ? undefined : 'none'}
                           onPointerDown={extra?.pointer ? (event) => handlePointerDown(measurement, event) : undefined}
                           onPointerEnter={extra?.pointer ? () => setHoveredId(measurement.id) : undefined}
                           onPointerLeave={extra?.pointer ? () => setHoveredId((current) => (current === measurement.id ? null : current)) : undefined}
                        />
                     ) : (
                        <circle
                           cx={ax}
                           cy={ay}
                           r={radius}
                           fill="none"
                           stroke={stroke}
                           strokeOpacity={extra?.opacity}
                           strokeWidth={width}
                           vectorEffect="non-scaling-stroke"
                           style={extra?.pointer ? { pointerEvents: 'stroke', cursor: selected ? 'move' : 'pointer' } : undefined}
                           pointerEvents={extra?.pointer ? undefined : 'none'}
                           onPointerDown={extra?.pointer ? (event) => handlePointerDown(measurement, event) : undefined}
                           onPointerEnter={extra?.pointer ? () => setHoveredId(measurement.id) : undefined}
                           onPointerLeave={extra?.pointer ? () => setHoveredId((current) => (current === measurement.id ? null : current)) : undefined}
                        />
                     );

                  return (
                     <g key={measurement.id}>
                        {/* Selection glow: a wide ring-tinted halo under the casing. */}
                        {selected ? shape('currentColor', casingWidth + GLOW_EXTRA, { opacity: 0.35 }) : null}
                        {/* Casing: a white halo so the shape reads over dark imagery. */}
                        {shape(MAP_OVERLAY_CASING, casingWidth)}
                        {/* Core: the measurement's own colour (map accent when unset). */}
                        {shape(core, coreWidth)}
                        {/* Hit-stroke: a fat transparent shape making the thin measurement selectable + draggable. */}
                        {interactive ? shape('transparent', HIT_WIDTH, { pointer: true }) : null}
                     </g>
                  );
               })}
            </g>
         </svg>

         {/* Endpoint / center dots (screen-space, constant size): a coloured core ringed in white. */}
         <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {measurements.map((measurement) => {
               const { ax, ay, bx, by } = pointsOf(measurement);
               const core = measurement.color ?? MAP_OVERLAY_CORE;
               const a = toScreen(ax, ay);
               if (measurement.kind === 'ruler') {
                  const b = toScreen(bx, by);
                  return (
                     <g key={measurement.id}>
                        <circle cx={a.x} cy={a.y} r={3.5} fill={core} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />
                        <circle cx={b.x} cy={b.y} r={3.5} fill={core} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />
                     </g>
                  );
               }
               return <circle key={measurement.id} cx={a.x} cy={a.y} r={3.5} fill={core} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />;
            })}
         </svg>

         {chipMeasurement ? <MeasurementChips measurement={chipMeasurement} toScreen={toScreen} scale={scale} chromeScale={chromeScale} pixelsLabel={t('MapView.measure.pixelsLabel')} pixelsAreaLabel={t('MapView.measure.pixelsAreaLabel')} radiusTitle={t('MapView.measure.radiusLabel')} areaTitle={t('MapView.measure.areaLabel')} /> : null}

         {editMeasurement ? <MapMeasurementHandles measurement={editMeasurement} viewport={viewport} /> : null}
      </div>
   );
});

/** The frosted reading chip(s) for a measurement: a ruler's distance, or a compass's radius + area. */
function MeasurementChips({ measurement, toScreen, scale, chromeScale, pixelsLabel, pixelsAreaLabel, radiusTitle, areaTitle }: {
   measurement: MapMeasurement;
   toScreen: (wx: number, wy: number) => { x: number; y: number };
   scale?: MapScale;
   chromeScale: number;
   pixelsLabel: string;
   pixelsAreaLabel: string;
   radiusTitle: string;
   areaTitle: string;
}) {
   const { ax, ay, bx, by } = pointsOf(measurement);
   const lengthPx = polylineLength([ax, ay, bx, by]); // ruler distance, or compass radius
   const distanceText = scale ? formatDistance(worldLengthToUnits(lengthPx, scale), scale.unit) : `${Math.round(lengthPx)} ${pixelsLabel}`;
   // Scale about the anchor (size only; the chip stays centered on its point).
   const chipTransform = `translate(-50%, -50%) scale(${chromeScale})`;

   if (measurement.kind === 'ruler') {
      const mid = toScreen((ax + bx) / 2, (ay + by) / 2);
      return (
         <span className={cn('absolute rounded px-1 py-0.5 text-[10px] tabular-nums text-foreground', MAP_FROST)} style={{ left: mid.x, top: mid.y, transform: chipTransform }}>
            {distanceText}
         </span>
      );
   }

   const areaText = scale ? formatArea(worldAreaToUnits(circleArea(lengthPx), scale), scale.unit) : `${Math.round(circleArea(lengthPx))} ${pixelsAreaLabel}`;
   const center = toScreen(ax, ay);
   return (
      <div className={cn('absolute flex flex-col items-center gap-0.5 rounded-md px-1.5 py-1 leading-tight', MAP_FROST)} style={{ left: center.x, top: center.y, transform: chipTransform }}>
         <span className="text-[10px] tabular-nums text-foreground" title={radiusTitle}>{distanceText}</span>
         <span className="text-[10px] tabular-nums text-foreground/90" title={areaTitle}>{areaText}</span>
      </div>
   );
}
