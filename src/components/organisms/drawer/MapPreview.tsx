// -- React Imports --
import { useEffect, useState } from 'react';

// -- Map Data Layer Imports --
import { getMap } from '@/lib/maps/mapRepository';
import { getMapBlob } from '@/lib/maps/mapAssetRepository';
import { getMapTileBlob } from '@/lib/maps/mapTileRepository';
import { overviewKey } from '@/lib/maps/mapTiling';

// -- Component Imports --
import { MapVignette } from '@/components/molecules/workspace-picker/MapVignette';
import { PREVIEW_PAGE_WIDTH } from '@/components/molecules/drawer/drawerPreviewStage';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { DrawerItem, MapReferenceContent } from '@/lib/types/drawer';

/*
 * Static preview of a saved MAP drawer item. The item's content is a REFERENCE (`{ rootMapId }`), so this
 * resolves the ROOT node from `db.maps`, then its base image from `mapAssets` (the small OVERVIEW for a tiled
 * map, never the gigapixel source), and shows it cover-filling a paper stage like a real map cover. A blank
 * map (no image yet) falls back to the shared `MapVignette` art. Reuses the existing map visuals - no new
 * chrome. Guarded so an odd/absent record renders the fallback rather than throwing.
 */

/** Tri-state: `loading` while the record/blob resolve, `empty` for a blank map, or the resolved image URL. */
type MapPreviewState = 'loading' | 'empty' | { url: string };

/** Resolves the root map node's base image (overview for a tiled map) to an object URL, revoked on change. */
function useMapPreviewImage(rootMapId: string): MapPreviewState {
   const [state, setState] = useState<MapPreviewState>('loading');

   useEffect(() => {
      let objectUrl: string | null = null;
      let cancelled = false;

      void (async () => {
         const node = await getMap(rootMapId);
         if (cancelled) return;
         if (!node?.imageAssetHash) return void setState('empty');
         const blob = node.tileset
            ? await getMapTileBlob(overviewKey(node.imageAssetHash))
            : await getMapBlob(node.imageAssetHash);
         if (cancelled) return;
         if (!blob) return void setState('empty');
         objectUrl = URL.createObjectURL(blob);
         setState({ url: objectUrl });
      })();

      return () => {
         cancelled = true;
         if (objectUrl) URL.revokeObjectURL(objectUrl);
         setState('loading');
      };
   }, [rootMapId]);

   return state;
}

export function MapPreview({ item, onReady }: { item: DrawerItem; onReady?: () => void }) {
   const state = useMapPreviewImage((item.content as MapReferenceContent).rootMapId);
   const isEmpty = state === 'empty';

   // A resolved blank map is final art: signal readiness once. A resolved image signals on its own load
   // instead; `loading` holds the spinner and signals nothing.
   useEffect(() => {
      if (isEmpty) onReady?.();
   }, [isEmpty, onReady]);

   return (
      <div className={cn('relative aspect-[4/3] overflow-hidden bg-paper-background text-paper-foreground', PREVIEW_PAGE_WIDTH)}>
         {typeof state === 'object' ? (
            <img src={state.url} alt="" onLoad={onReady} onError={onReady} className="absolute inset-0 h-full w-full object-cover object-center" />
         ) : (
            <MapVignette />
         )}
      </div>
   );
}
