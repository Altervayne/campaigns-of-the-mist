// -- React Imports --
import { memo, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronsRight } from 'lucide-react';

// -- Geometry Imports --
import { regionWorldAABB } from '@/lib/maps/regionGeometry';

// -- Hook Imports --
import { useRegionActivation } from './useRegionActivation';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapRegion } from '@/lib/types/map';

/*
 * Region CHROME: an HTML pill anchored at the region's projected top-left corner, in SCREEN space over the
 * world layer - constant on-screen size and UPRIGHT (never rotated with the shape), the SVG-geometry /
 * HTML-chrome split the board uses. It carries the enter chevron + "Enter · Name", and mirrors the shape's
 * activation: single-click opens the detail window, double-click enters the child. Inert while a placement/
 * draw tool is armed. Theme-tokened.
 */

/** Screen-px inset from the region's corner so the pill sits just inside the outline. */
const CORNER_INSET = 8;

interface MapRegionChromeProps {
   regions: MapRegion[];
   viewport: Viewport;
   /** When false (a placement/draw tool active), the chrome is inert. */
   interactive: boolean;
   onOpen: (region: MapRegion) => void;
   onEnter: (region: MapRegion) => void;
}

export const MapRegionChrome = memo(function MapRegionChrome({ regions, viewport, interactive, onOpen, onEnter }: MapRegionChromeProps) {
   const { t } = useTranslation();
   const activation = useRegionActivation(onOpen, onEnter);

   // Keep a pill click from also starting a surface pan.
   const stop = (event: ReactPointerEvent) => event.stopPropagation();

   return (
      <>
         {regions.map((region) => {
            const aabb = regionWorldAABB(region);
            const left = viewport.x + aabb.x * viewport.zoom + CORNER_INSET;
            const top = viewport.y + aabb.y * viewport.zoom + CORNER_INSET;
            const handlers = interactive ? activation(region) : undefined;
            const label = region.label.trim() || t('MapView.region.untitled');
            return (
               <button
                  key={region.id}
                  type="button"
                  onPointerDown={interactive ? stop : undefined}
                  onClick={handlers?.onClick}
                  onDoubleClick={handlers?.onDoubleClick}
                  tabIndex={interactive ? 0 : -1}
                  aria-label={t('MapView.region.openNamed', { name: label })}
                  className={cn(
                     'absolute flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-foreground transition-colors',
                     MAP_FROST,
                     interactive
                        ? 'cursor-pointer hover:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                        : 'pointer-events-none opacity-80',
                  )}
                  style={{ left, top }}
               >
                  <ChevronsRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="max-w-[10rem] truncate font-medium">{t('MapView.region.enterLabel', { name: label })}</span>
               </button>
            );
         })}
      </>
   );
});
