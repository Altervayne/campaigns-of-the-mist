// -- React Imports --
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Maximize } from 'lucide-react';

// -- Component Imports --
import { MistSpinner } from '@/components/molecules/MistSpinner';

// -- Hook Imports --
import { useMapCamera } from './useMapCamera';
import { useMapImageUrl } from './useMapImageUrl';

// -- Type Imports --
import type { MapNode } from '@/lib/types/map';

/*
 * The map render surface: a single `<img>` in a CSS-transform world layer, panned by drag and zoomed to
 * the cursor by wheel. The image lives at world (0,0) sized to its natural dimensions; `max-w-none` keeps
 * it from being clamped inside the zero-size transform container. The camera hook seeds from the map's
 * saved viewport (or a fit) and debounce-persists changes. No tiling in B1 - one GPU texture for the
 * whole image.
 */

export function MapImageLayer({ map }: { map: MapNode }) {
   const { t } = useTranslation();
   const surfaceRef = useRef<HTMLDivElement>(null);
   const dims = map.dims!; // rendered only when an image (and thus dims) is present
   const { viewport, onPointerDown, onPointerMove, onPointerUp, onWheel, fitToView } = useMapCamera(surfaceRef, map.id, dims, map.viewport);
   const url = useMapImageUrl(map.imageAssetHash);

   return (
      <div className="absolute inset-0 overflow-hidden bg-muted/30">
         <div
            ref={surfaceRef}
            className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onWheel={onWheel}
         >
            {url ? (
               <div
                  className="absolute left-0 top-0 origin-top-left"
                  style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`, willChange: 'transform' }}
               >
                  <img
                     src={url}
                     alt={map.name}
                     draggable={false}
                     className="pointer-events-none absolute left-0 top-0 max-w-none select-none"
                     style={{ width: dims.width, height: dims.height }}
                  />
               </div>
            ) : (
               <div className="flex h-full items-center justify-center text-muted-foreground">
                  <MistSpinner variant="disc" size={28} label={t('MapView.loadingImage')} />
               </div>
            )}
         </div>

         {/* Fit-to-view: re-frames the whole image, escaping a lost or over-zoomed camera. */}
         <button
            type="button"
            onClick={fitToView}
            title={t('MapView.fitToView')}
            aria-label={t('MapView.fitToView')}
            className="absolute bottom-4 right-4 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card/90 text-muted-foreground shadow-sm backdrop-blur-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
         >
            <Maximize className="h-4 w-4" />
         </button>
      </div>
   );
}
