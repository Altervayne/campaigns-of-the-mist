// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Scaling } from 'lucide-react';

// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The chrome-scale toggle: a view-cluster button (in the main toolbar) that flips whether the current node's
 * screen-anchored chrome (pins, labels, region pills, reading chips) scales with the camera zoom or stays a
 * constant on-screen size. A display pref, so it stays available in the locked View mode. Per-node, persisted.
 */

export function MapChromeScaleToggle() {
   const { t } = useTranslation();
   const scalesWithZoom = useMapStore((state) => state.map?.chromeScalesWithZoom ?? false);
   const { toggleChromeScale } = useMapActions();

   const label = scalesWithZoom ? t('MapView.display.constantSize') : t('MapView.display.scaleWithZoom');
   return (
      <Tooltip>
         <TooltipTrigger asChild>
            <button
               type="button"
               onClick={() => void toggleChromeScale()}
               className="flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-secondary aria-pressed:text-secondary-foreground aria-pressed:inset-ring-1 aria-pressed:inset-ring-line"
               aria-label={label}
               aria-pressed={scalesWithZoom}
            >
               <Scaling className="h-4 w-4" />
            </button>
         </TooltipTrigger>
         <TooltipContent>{label}</TooltipContent>
      </Tooltip>
   );
}
