// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Ruler } from 'lucide-react';

// -- Scale Imports --
import { formatUnitCount, niceScaleBar } from '@/lib/maps/mapScale';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions, useMapEditable } from '@/lib/stores/mapStore';

/*
 * The persistent scale bar: bottom-right chrome that reads the node's calibrated `unitsPerPx` and the live
 * camera zoom to draw a bracket spanning a round number of real units, relabelled as the camera zooms. When
 * the node is uncalibrated it collapses to a "Set scale" affordance; either way, arming or re-arming the
 * calibrate tool runs the two-click pick. Constant on-screen size, theme-tokened + frosted.
 */

export function MapScaleBar() {
   const { t } = useTranslation();
   const scale = useMapStore((state) => state.map?.scale);
   const liveZoom = useMapStore((state) => state.liveZoom);
   const editable = useMapEditable();
   const { setTool } = useMapActions();

   const bar = scale ? niceScaleBar(scale.unitsPerPx, liveZoom) : null;

   if (!scale || !bar) {
      // Nothing to read yet; setting a scale is authoring, so the affordance is gone in the locked View mode.
      if (!editable) return null;
      return (
         <button
            type="button"
            onClick={() => setTool('calibrate')}
            className={cn('absolute bottom-5 right-4 z-20 flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', MAP_FROST)}
            title={t('MapView.scale.setScale')}
         >
            <Ruler className="h-3.5 w-3.5" />
            {t('MapView.scale.setScale')}
         </button>
      );
   }

   const barBody = (
      <>
         <span className="text-[11px] tabular-nums text-foreground">
            {formatUnitCount(bar.units)} {scale.unit}
         </span>
         {/* A bracket spanning the bar's on-screen width; the foreground rule reads over any map. */}
         <span className="h-1.5 border-x border-b border-foreground/70" style={{ width: bar.widthPx }} aria-hidden />
      </>
   );

   // View mode reads the calibrated bar but never re-arms calibrate: a display-only readout, no click.
   if (!editable) {
      return (
         <div className={cn('absolute bottom-5 right-4 z-20 flex flex-col items-center gap-1 rounded-md px-3 py-1.5', MAP_FROST)}>
            {barBody}
         </div>
      );
   }

   return (
      <button
         type="button"
         onClick={() => setTool('calibrate')}
         className={cn('absolute bottom-5 right-4 z-20 flex flex-col items-center gap-1 rounded-md px-3 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', MAP_FROST)}
         title={t('MapView.scale.recalibrate')}
      >
         {barBody}
      </button>
   );
}
