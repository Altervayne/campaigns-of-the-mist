// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Hook Imports --
import { useMeasurementHandleDrag } from './useMeasurementHandleDrag';

// -- Chrome Imports --
import { MAP_OVERLAY_CASING, MAP_OVERLAY_CORE } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapMeasurement } from '@/lib/types/map';

/*
 * The selected measurement's edit handles (screen-space overlay projected from its world points, so the handles
 * keep a constant grab size at any zoom, on top of the shape's own hit target). A ruler gets a draggable dot at
 * each endpoint; a compass gets one dot on its radius edge - dragging it resizes the radius while the center
 * stays put (the whole-shape move already rides the ring body, so no center handle). Only the dots take pointer
 * events, so a press on the shape body between them still falls through to the whole-shape move.
 */

/** On-screen radius of a handle's visible dot / its (larger) transparent hit target. */
const HANDLE_R = 5.5;
const HANDLE_HIT_R = 10;

export function MapMeasurementHandles({ measurement, viewport }: { measurement: MapMeasurement; viewport: Viewport }) {
   const { t } = useTranslation();
   const onHandlePointerDown = useMeasurementHandleDrag(measurement.id, measurement.points, viewport.zoom);

   const toScreen = (wx: number, wy: number) => ({ x: viewport.x + wx * viewport.zoom, y: viewport.y + wy * viewport.zoom });

   // Ruler: both endpoints (points 0 and 1). Compass: the radius edge point (point 1) only - the center is fixed.
   const handles = measurement.kind === 'ruler'
      ? [{ index: 0, label: t('MapView.measure.endpointHandle') }, { index: 1, label: t('MapView.measure.endpointHandle') }]
      : [{ index: 1, label: t('MapView.measure.radiusHandle') }];

   return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
         {handles.map(({ index, label }) => {
            const p = toScreen(measurement.points[index * 2], measurement.points[index * 2 + 1]);
            return (
               <g
                  key={index}
                  className="cursor-grab"
                  style={{ pointerEvents: 'all' }}
                  onPointerDown={(event) => onHandlePointerDown(index, event)}
               >
                  <title>{label}</title>
                  <circle cx={p.x} cy={p.y} r={HANDLE_HIT_R} fill="transparent" />
                  <circle cx={p.x} cy={p.y} r={HANDLE_R} fill={MAP_OVERLAY_CASING} stroke={MAP_OVERLAY_CORE} strokeWidth={1.5} pointerEvents="none" />
               </g>
            );
         })}
      </svg>
   );
}
