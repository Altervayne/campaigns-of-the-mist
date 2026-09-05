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

/*
 * Static preview of a saved MAP drawer item. The item's content is a REFERENCE (`{ rootMapId }`), so this
 * resolves the ROOT node from `db.maps`, then its base image from `mapAssets` (the small OVERVIEW for a tiled
 * map, never the gigapixel source), and shows it cover-filling a paper stage like a real map cover. A blank
 * map (no image yet) falls back to the shared `MapVignette` art. Reuses the existing map visuals - no new
 * chrome. Guarded so an odd/absent record renders the fallback rather than throwing.
 */

/** Resolves the root map node's base image (overview for a tiled map) to an object URL, revoked on change. */
function useMapPreviewImage(rootMapId: string): string | null {
   const [url, setUrl] = useState<string | null>(null);

   useEffect(() => {
      let objectUrl: string | null = null;
      let cancelled = false;

      void (async () => {
         const node = await getMap(rootMapId);
         if (cancelled || !node?.imageAssetHash) return;
         const blob = node.tileset
            ? await getMapTileBlob(overviewKey(node.imageAssetHash))
            : await getMapBlob(node.imageAssetHash);
         if (cancelled || !blob) return;
         objectUrl = URL.createObjectURL(blob);
         setUrl(objectUrl);
      })();

      return () => {
         cancelled = true;
         if (objectUrl) URL.revokeObjectURL(objectUrl);
         setUrl(null);
      };
   }, [rootMapId]);

   return url;
}

export function MapPreview({ rootMapId }: { rootMapId: string }) {
   const imageUrl = useMapPreviewImage(rootMapId);

   return (
      <div className={cn('relative aspect-[4/3] overflow-hidden bg-paper-background text-paper-foreground', PREVIEW_PAGE_WIDTH)}>
         {imageUrl ? (
            <img src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover object-center" />
         ) : (
            <MapVignette />
         )}
      </div>
   );
}
