// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Eye, EyeOff } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The measurements layer toggle: a small frosted eye in the bottom-left corner (beside the chrome-scale
 * toggle) that shows/hides the whole measurements layer. Shown only when the current node has at least one
 * measurement (no clutter otherwise). Theme-tokened + frosted, constant on-screen size.
 */

export function MapMeasurementsToggle() {
   const { t } = useTranslation();
   const hasMeasurements = useMapStore((state) => (state.map?.measurements?.length ?? 0) > 0);
   const visible = useMapStore((state) => state.measurementsVisible);
   const { toggleMeasurementsVisible } = useMapActions();

   if (!hasMeasurements) return null;

   const label = visible ? t('MapView.measure.hideLayer') : t('MapView.measure.showLayer');
   return (
      <button
         type="button"
         onClick={toggleMeasurementsVisible}
         className={cn('absolute bottom-5 left-14 z-20 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', MAP_FROST)}
         title={label}
         aria-label={label}
         aria-pressed={!visible}
      >
         {visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      </button>
   );
}
