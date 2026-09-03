// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Scaling } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The chrome-scale toggle: a small frosted button in the bottom-left corner that flips whether the current
 * node's screen-anchored chrome (pins, labels, region pills, reading chips) scales with the camera zoom or
 * stays a constant on-screen size. Per-node, persisted. Theme-tokened + frosted, constant on-screen size.
 */

export function MapChromeScaleToggle() {
   const { t } = useTranslation();
   const scalesWithZoom = useMapStore((state) => state.map?.chromeScalesWithZoom ?? false);
   const { toggleChromeScale } = useMapActions();

   const label = scalesWithZoom ? t('MapView.display.constantSize') : t('MapView.display.scaleWithZoom');
   return (
      <button
         type="button"
         onClick={() => void toggleChromeScale()}
         className={cn('absolute bottom-5 left-4 z-20 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', MAP_FROST)}
         title={label}
         aria-label={label}
         aria-pressed={scalesWithZoom}
      >
         <Scaling className="h-4 w-4" />
      </button>
   );
}
