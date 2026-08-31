// -- React Imports --
import { useEffect, useState } from 'react';

// -- Map Data Layer Imports --
import { getMapBlob } from '@/lib/maps/mapAssetRepository';
import { getMapTileBlob } from '@/lib/maps/mapTileRepository';
import { overviewKey } from '@/lib/maps/mapTiling';

// -- Type Imports --
import type { MapNode } from '@/lib/types/map';

/*
 * Resolves a map's BASE texture to an object-URL for the render layer, revoking it on change/unmount so a
 * swapped or closed image never leaks. The base is the whole source for a common-case map, but for an
 * oversized (tiled) map it is the small OVERVIEW - never the gigapixel source - so the resident texture
 * stays cheap. Returns `null` until the blob resolves (or before an image exists).
 */
export function useMapBaseTexture(map: MapNode): string | null {
   const hash = map.imageAssetHash;
   const tiled = !!map.tileset;
   const [url, setUrl] = useState<string | null>(null);

   useEffect(() => {
      if (!hash) return; // reset handled by the previous effect's cleanup (+ initial null)
      let objectUrl: string | null = null;
      let cancelled = false;
      const fetchBlob = tiled ? getMapTileBlob(overviewKey(hash)) : getMapBlob(hash);
      void fetchBlob.then((blob) => {
         if (cancelled || !blob) return;
         objectUrl = URL.createObjectURL(blob);
         setUrl(objectUrl);
      });
      return () => {
         cancelled = true;
         if (objectUrl) URL.revokeObjectURL(objectUrl);
         setUrl(null);
      };
   }, [hash, tiled]);

   return url;
}
