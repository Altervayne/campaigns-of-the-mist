// -- React Imports --
import { memo, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, Layers } from 'lucide-react';

// -- Geometry Imports --
import { regionCentroidWorld } from '@/lib/maps/regionGeometry';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapRegion } from '@/lib/types/map';

/*
 * Region CHROME: HTML overlays (the enterable glyph, the label, the hover "Enter" affordance) at the
 * region's projected centroid, in SCREEN space over the world layer. The SVG geometry / HTML chrome split
 * the board uses: the shape scales with the map, its chrome stays a constant on-screen size and UPRIGHT
 * (never rotated with the shape). A pill both marks the area enterable and enters on click; the shape fill
 * is the larger hit-target. Inert while the region-draw tool is armed. Theme-tokened.
 */

interface MapRegionChromeProps {
   regions: MapRegion[];
   viewport: Viewport;
   /** When false (region-draw tool active), the chrome is inert. */
   interactive: boolean;
   onEnter: (region: MapRegion) => void;
}

export const MapRegionChrome = memo(function MapRegionChrome({ regions, viewport, interactive, onEnter }: MapRegionChromeProps) {
   const { t } = useTranslation();

   // Keep a pill click from also starting a surface pan.
   const stop = (event: ReactPointerEvent) => event.stopPropagation();

   return (
      <>
         {regions.map((region) => {
            const centroid = regionCentroidWorld(region);
            const left = viewport.x + centroid.x * viewport.zoom;
            const top = viewport.y + centroid.y * viewport.zoom;
            return (
               <button
                  key={region.id}
                  type="button"
                  onPointerDown={interactive ? stop : undefined}
                  onClick={interactive ? () => onEnter(region) : undefined}
                  tabIndex={interactive ? 0 : -1}
                  aria-label={region.label ? t('MapView.region.enterNamed', { name: region.label }) : t('MapView.region.enter')}
                  className={cn(
                     'group absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full border border-border bg-card/90 px-2.5 py-1 text-xs text-foreground shadow-sm backdrop-blur-sm transition-colors',
                     interactive
                        ? 'cursor-pointer hover:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                        : 'pointer-events-none opacity-80',
                  )}
                  style={{ left, top }}
               >
                  <Layers className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  {region.label ? <span className="max-w-[10rem] truncate font-medium">{region.label}</span> : null}
                  {interactive ? (
                     <span className="flex items-center gap-0.5 font-medium text-muted-foreground group-hover:text-foreground">
                        {t('MapView.region.enter')}
                        <ChevronRight className="h-3.5 w-3.5" />
                     </span>
                  ) : null}
               </button>
            );
         })}
      </>
   );
});
