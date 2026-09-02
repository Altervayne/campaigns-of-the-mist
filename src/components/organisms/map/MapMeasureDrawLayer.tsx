// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Scale Imports --
import { circleArea, formatArea, formatDistance, polylineLength, worldAreaToUnits, worldLengthToUnits } from '@/lib/maps/mapScale';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST, MAP_OVERLAY_CASING, MAP_OVERLAY_CASING_WIDTH, MAP_OVERLAY_CORE, MAP_OVERLAY_CORE_WIDTH } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapScale } from '@/lib/types/map';
import type { MeasureKind } from '@/lib/stores/mapStore';
import type { MeasureDrawPoint } from './useMapMeasureDraw';

/*
 * The measure-tool draw preview: the in-progress ruler line or compass circle while the drag is live (screen-
 * space overlay projected from world points, so it stays crisp at any zoom). A dashed casing/core reads over
 * any map, and live chips show the distance (ruler) or radius + area (compass) derived from the node's scale,
 * falling back to pixels when uncalibrated. Ephemeral - the committed measurement renders in MapMeasurementsLayer.
 */

export function MapMeasureDrawLayer({ kind, start, cursor, viewport, scale }: {
   kind: MeasureKind;
   start: MeasureDrawPoint | null;
   cursor: MeasureDrawPoint | null;
   viewport: Viewport;
   scale?: MapScale;
}) {
   const { t } = useTranslation();
   const activeColor = useMapStore((state) => state.activeColor);
   if (!start || !cursor) return null;

   const core = activeColor ?? MAP_OVERLAY_CORE;
   const a = { x: viewport.x + start.x * viewport.zoom, y: viewport.y + start.y * viewport.zoom };
   const b = { x: viewport.x + cursor.x * viewport.zoom, y: viewport.y + cursor.y * viewport.zoom };
   const radiusPx = polylineLength([start.x, start.y, cursor.x, cursor.y]); // level-0 distance between the two points
   const distanceText = scale ? formatDistance(worldLengthToUnits(radiusPx, scale), scale.unit) : `${Math.round(radiusPx)} ${t('MapView.measure.pixelsLabel')}`;
   const areaText = scale ? formatArea(worldAreaToUnits(circleArea(radiusPx), scale), scale.unit) : `${Math.round(circleArea(radiusPx))} ${t('MapView.measure.pixelsAreaLabel')}`;
   const screenRadius = radiusPx * viewport.zoom;

   return (
      <div className="pointer-events-none absolute inset-0 z-20">
         <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {kind === 'ruler' ? (
               <>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={MAP_OVERLAY_CASING} strokeWidth={MAP_OVERLAY_CASING_WIDTH} strokeLinecap="round" strokeDasharray="5 4" />
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={core} strokeWidth={MAP_OVERLAY_CORE_WIDTH} strokeLinecap="round" strokeDasharray="5 4" />
               </>
            ) : (
               <>
                  <circle cx={a.x} cy={a.y} r={screenRadius} fill="none" stroke={MAP_OVERLAY_CASING} strokeWidth={MAP_OVERLAY_CASING_WIDTH} strokeDasharray="5 4" />
                  <circle cx={a.x} cy={a.y} r={screenRadius} fill="none" stroke={core} strokeWidth={MAP_OVERLAY_CORE_WIDTH} strokeDasharray="5 4" />
                  {/* The radius spoke, so the drag reads as "drag out a radius". */}
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={core} strokeWidth={MAP_OVERLAY_CORE_WIDTH} strokeDasharray="5 4" />
               </>
            )}
            {/* Anchor + cursor dots: a coloured core ringed in white, so each reads on any background. */}
            <circle cx={a.x} cy={a.y} r={3.5} fill={core} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />
            <circle cx={b.x} cy={b.y} r={3.5} fill={core} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />
         </svg>

         {/* Live reading near the cursor: distance (ruler), or radius + area (compass). */}
         <div className={cn('absolute -translate-y-full rounded-lg px-2 py-1', MAP_FROST)} style={{ left: b.x + 10, top: b.y - 6 }}>
            <span className="text-xs font-medium tabular-nums text-foreground">{distanceText}</span>
            {kind === 'compass' ? <span className="mt-0.5 block text-[11px] tabular-nums text-foreground/90">{areaText}</span> : null}
            {!scale ? <span className="mt-0.5 block text-[10px] text-foreground/80">{t('MapView.measure.setScaleNudge')}</span> : null}
         </div>
      </div>
   );
}
