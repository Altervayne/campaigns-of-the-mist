// -- React Imports --
import { memo, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, Layers } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapRegion } from '@/lib/types/map';
import type { ScreenRect } from '@/lib/stores/mapStore';

/*
 * Region overlays on the current node: a dashed rectangle per child area, projected into screen space over
 * the world layer so its outline and chips stay a constant on-screen size at any zoom. Each is state-legible
 * (a corner glyph marks it enterable) and shows an "Enter" affordance on hover. Clicking enters the child;
 * the click's screen rect seeds the fly-in. Interactive only while the pan tool is active, so drawing a new
 * region never triggers an enter. Chrome is theme-tokened.
 */

interface MapRegionsLayerProps {
   regions: MapRegion[];
   viewport: Viewport;
   /** When false (region-draw tool active), overlays are inert so a drag never enters. */
   interactive: boolean;
   onEnter: (region: MapRegion, fromRect: ScreenRect) => void;
}

export const MapRegionsLayer = memo(function MapRegionsLayer({ regions, viewport, interactive, onEnter }: MapRegionsLayerProps) {
   return (
      <>
         {regions.map((region) => {
            const rect: ScreenRect = {
               x: viewport.x + region.bounds.x * viewport.zoom,
               y: viewport.y + region.bounds.y * viewport.zoom,
               width: region.bounds.width * viewport.zoom,
               height: region.bounds.height * viewport.zoom,
            };
            return <RegionOverlay key={region.id} region={region} rect={rect} interactive={interactive} onEnter={onEnter} />;
         })}
      </>
   );
});

function RegionOverlay({
   region,
   rect,
   interactive,
   onEnter,
}: {
   region: MapRegion;
   rect: ScreenRect;
   interactive: boolean;
   onEnter: (region: MapRegion, fromRect: ScreenRect) => void;
}) {
   const { t } = useTranslation();

   // Keep the pointer-down from reaching the surface (which would start a pan) when entering.
   const stop = (event: ReactPointerEvent) => event.stopPropagation();

   return (
      <button
         type="button"
         onPointerDown={interactive ? stop : undefined}
         onClick={interactive ? () => onEnter(region, rect) : undefined}
         tabIndex={interactive ? 0 : -1}
         aria-label={region.label ? t('MapView.region.enterNamed', { name: region.label }) : t('MapView.region.enter')}
         className={cn(
            'group absolute flex items-center justify-center rounded-md border-2 border-dashed transition-colors',
            'border-ring/70 bg-ring/5',
            interactive ? 'cursor-pointer hover:border-ring hover:bg-ring/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring' : 'pointer-events-none',
         )}
         style={{ left: rect.x, top: rect.y, width: Math.max(0, rect.width), height: Math.max(0, rect.height) }}
      >
         {/* Corner glyph: this rectangle opens a place (enterable-state legible). */}
         <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-card/85 text-muted-foreground shadow-sm">
            <Layers className="h-3 w-3" />
         </span>

         {/* Label pinned bottom-left when named. */}
         {region.label ? (
            <span className="absolute bottom-1 left-1 max-w-[90%] truncate rounded bg-card/85 px-1.5 py-0.5 text-xs text-foreground shadow-sm">
               {region.label}
            </span>
         ) : null}

         {/* Enter affordance, revealed on hover. */}
         {interactive ? (
            <span className="flex items-center gap-1 rounded-full border border-border bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground opacity-0 shadow-sm backdrop-blur-sm transition-opacity group-hover:opacity-100">
               {t('MapView.region.enter')}
               <ChevronRight className="h-3.5 w-3.5" />
            </span>
         ) : null}
      </button>
   );
}
