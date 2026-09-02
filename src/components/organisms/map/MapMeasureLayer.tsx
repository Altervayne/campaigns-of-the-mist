// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Scale Imports --
import { formatDistance, polylineLength, worldLengthToUnits } from '@/lib/maps/mapScale';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST, MAP_OVERLAY_CASING, MAP_OVERLAY_CASING_WIDTH, MAP_OVERLAY_CORE, MAP_OVERLAY_CORE_WIDTH } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapScale } from '@/lib/types/map';
import type { MeasurePoint } from './useMapMeasure';

/*
 * Renders the ephemeral ruler over the surface (screen-space overlay projected from world points, so the
 * line stays crisp at any zoom): the polyline + vertex dots, per-segment lengths at each midpoint (only past
 * one segment, so they don't echo the total), and a running total near the last vertex/cursor. Distance is
 * derived from the level-0 length and the node's scale; an uncalibrated node reads in pixels with a nudge to
 * set a scale. Nothing here is stored - the ruler is purely ephemeral (a persistent route is the path tool).
 */

export function MapMeasureLayer({ points, cursor, finished, viewport, scale }: {
   points: MeasurePoint[];
   cursor: MeasurePoint | null;
   finished: boolean;
   viewport: Viewport;
   scale?: MapScale;
}) {
   const { t } = useTranslation();
   if (points.length === 0) return null;

   const toScreen = (point: MeasurePoint) => ({ x: viewport.x + point.x * viewport.zoom, y: viewport.y + point.y * viewport.zoom });
   // The vertex chain, plus the live rubber-band end while extending the run.
   const chain = !finished && cursor ? [...points, cursor] : points;
   const screen = chain.map(toScreen);

   const label = (px: number) => (scale ? formatDistance(worldLengthToUnits(px, scale), scale.unit) : `${Math.round(px)} ${t('MapView.measure.pixelsLabel')}`);
   const flat = chain.flatMap((point) => [point.x, point.y]);
   const totalScreen = screen[screen.length - 1];
   const drawingTail = !finished && !!cursor;

   return (
      <div className="pointer-events-none absolute inset-0 z-20">
         <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {/* Casing pass: a wide white halo under every segment, so the run reads over a dark map. */}
            {screen.slice(1).map((point, index) => (
               <line
                  key={`casing-${index}`}
                  x1={screen[index].x}
                  y1={screen[index].y}
                  x2={point.x}
                  y2={point.y}
                  stroke={MAP_OVERLAY_CASING}
                  strokeWidth={MAP_OVERLAY_CASING_WIDTH}
                  strokeDasharray={drawingTail && index === screen.length - 2 ? '5 4' : undefined}
               />
            ))}
            {/* Core pass: the gold rule on top, reads over a light map; the live tail stays dashed. */}
            {screen.slice(1).map((point, index) => (
               <line
                  key={`core-${index}`}
                  x1={screen[index].x}
                  y1={screen[index].y}
                  x2={point.x}
                  y2={point.y}
                  stroke={MAP_OVERLAY_CORE}
                  strokeWidth={MAP_OVERLAY_CORE_WIDTH}
                  strokeDasharray={drawingTail && index === screen.length - 2 ? '5 4' : undefined}
               />
            ))}
            {/* Vertices: a gold dot ringed in white, so each reads on any background. */}
            {screen.map((point, index) => (
               <circle key={index} cx={point.x} cy={point.y} r={3.5} fill={MAP_OVERLAY_CORE} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />
            ))}
         </svg>

         {/* Per-segment lengths at each midpoint, once there is more than one segment. */}
         {screen.length > 2
            ? screen.slice(1).map((point, index) => {
                 const from = chain[index];
                 const to = chain[index + 1];
                 const midX = (screen[index].x + point.x) / 2;
                 const midY = (screen[index].y + point.y) / 2;
                 return (
                    <span
                       key={index}
                       className={cn('absolute -translate-x-1/2 -translate-y-1/2 rounded px-1 py-0.5 text-[10px] tabular-nums text-foreground', MAP_FROST)}
                       style={{ left: midX, top: midY }}
                    >
                       {label(Math.hypot(to.x - from.x, to.y - from.y))}
                    </span>
                 );
              })
            : null}

         {/* Running total near the last vertex / cursor. */}
         {screen.length > 1 ? (
            <div
               className={cn('absolute -translate-y-full rounded-lg px-2 py-1', MAP_FROST)}
               style={{ left: totalScreen.x + 10, top: totalScreen.y - 6 }}
            >
               <span className="text-xs font-medium tabular-nums text-foreground">{label(polylineLength(flat))}</span>
               {!scale ? <span className="mt-0.5 block text-[10px] text-foreground/80">{t('MapView.measure.setScaleNudge')}</span> : null}
            </div>
         ) : null}
      </div>
   );
}
