// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Eye, EyeOff } from 'lucide-react';

// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The measurements layer toggle: a view-cluster button (in the main toolbar) that shows/hides the whole
 * measurements layer. Shown only when the current node has at least one measurement (no clutter otherwise).
 * A display pref, so it stays available in the locked View mode.
 */

export function MapMeasurementsToggle() {
   const { t } = useTranslation();
   const hasMeasurements = useMapStore((state) => (state.map?.measurements?.length ?? 0) > 0);
   const visible = useMapStore((state) => state.measurementsVisible);
   const { toggleMeasurementsVisible } = useMapActions();

   if (!hasMeasurements) return null;

   const label = visible ? t('MapView.measure.hideLayer') : t('MapView.measure.showLayer');
   return (
      <Tooltip>
         <TooltipTrigger asChild>
            <button
               type="button"
               onClick={toggleMeasurementsVisible}
               className="flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
               aria-label={label}
               aria-pressed={!visible}
            >
               {visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
         </TooltipTrigger>
         <TooltipContent>{label}</TooltipContent>
      </Tooltip>
   );
}
