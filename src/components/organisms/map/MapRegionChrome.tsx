// -- React Imports --
import { memo, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, Link2, Link2Off } from 'lucide-react';

// -- Geometry Imports --
import { regionWorldAABB } from '@/lib/maps/regionGeometry';
import { pillScreenAnchor } from '@/lib/maps/regionPillAnchor';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapRegion } from '@/lib/types/map';

/*
 * Region CHROME: an HTML pill anchored at the region's projected top-left corner, in SCREEN space over the
 * world layer - constant on-screen size and UPRIGHT (never rotated with the shape), the SVG-geometry /
 * HTML-chrome split the board uses. It carries a chevron + "Enter · Name" and enters the child map on click
 * (the area's detail window is the shape's double-click). As the only enter affordance the pill clamps into
 * the visible surface while any part of the region shows, and hides once the region is fully off-screen.
 * Inert while a creation/calibrate tool is armed. Theme-tokened.
 */

/** Screen-px inset from the region's corner (and the surface edge, when clamped) so the pill sits inside. */
const CORNER_INSET = 8;

interface MapRegionChromeProps {
   regions: MapRegion[];
   viewport: Viewport;
   /** The surface rect (screen coords); its size clamps the pill so it can't scroll out of reach. */
   clipRect: { width: number; height: number };
   /** When false (a creation/calibrate tool active), the chrome is inert. */
   interactive: boolean;
   /** The currently-selected region id (a highlight), or `null`. */
   selectedId: string | null;
   /** Region ids excluded by the legend tag filter (via the `mapLocation` join). */
   excludedPlaceIds: ReadonlySet<string>;
   /** How an excluded region's pill renders: faded-but-clickable, or not rendered at all. */
   filterMode: 'dim' | 'hide';
   /** On-screen size factor (1 = constant size); scales each pill about its corner anchor, position unchanged. */
   chromeScale: number;
   /** Ids of link regions whose target no longer resolves; they get the dead treatment + broken glyph. */
   brokenIds: ReadonlySet<string>;
   onEnter: (region: MapRegion) => void;
}

export const MapRegionChrome = memo(function MapRegionChrome({ regions, viewport, clipRect, interactive, selectedId, excludedPlaceIds, filterMode, chromeScale, brokenIds, onEnter }: MapRegionChromeProps) {
   const { t } = useTranslation();

   // Keep a pill press from reaching the surface (a left press there deselects; a right/middle press pans).
   const stop = (event: ReactPointerEvent) => event.stopPropagation();

   return (
      <>
         {regions.map((region) => {
            const excluded = excludedPlaceIds.has(region.id);
            if (excluded && filterMode === 'hide') return null; // hide mode drops the enter pill too
            const aabb = regionWorldAABB(region);
            const box = {
               x: viewport.x + aabb.x * viewport.zoom,
               y: viewport.y + aabb.y * viewport.zoom,
               width: aabb.width * viewport.zoom,
               height: aabb.height * viewport.zoom,
            };
            const anchor = pillScreenAnchor(box, clipRect, CORNER_INSET);
            if (!anchor) return null; // region fully off-screen
            const label = region.label.trim() || t('MapView.region.untitled');
            // State glyph: owned is unmarked; a live link wears Link2, a broken one Link2Off + the dead treatment.
            const linked = region.target.kind === 'link';
            const brokenLink = linked && brokenIds.has(region.id);
            return (
               <button
                  key={region.id}
                  type="button"
                  onPointerDown={interactive ? stop : undefined}
                  onClick={interactive ? () => onEnter(region) : undefined}
                  tabIndex={interactive ? 0 : -1}
                  title={brokenLink ? t('MapView.subArea.brokenTitle') : label}
                  aria-label={t('MapView.region.enterNamed', { name: label })}
                  className={cn(
                     'absolute flex items-start gap-1.5 rounded-md px-2 py-1 text-xs text-foreground transition-colors',
                     MAP_FROST,
                     interactive
                        ? 'cursor-pointer hover:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                        : 'pointer-events-none opacity-80',
                     // Dim mode: fade the pill but keep it clickable, so a filtered region stays enterable.
                     excluded && 'opacity-40',
                     brokenLink && 'opacity-60',
                     selectedId === region.id && 'border-ring ring-2 ring-ring',
                  )}
                  // Scale about the corner anchor so the pill grows/shrinks without leaving its region.
                  style={{ left: anchor.left, top: anchor.top, transform: chromeScale === 1 ? undefined : `scale(${chromeScale})`, transformOrigin: 'top left' }}
               >
                  <ChevronRight className="mt-px h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="line-clamp-2 max-w-[13rem] font-medium">{t('MapView.region.enterLabel', { name: label })}</span>
                  {brokenLink ? (
                     <Link2Off className="mt-px h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden />
                  ) : linked ? (
                     <Link2 className="mt-px h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  ) : null}
               </button>
            );
         })}
      </>
   );
});
