// -- React Imports --
import { useEffect, useState } from 'react';

// -- Map Data Layer Imports --
import { getMapBlob } from '@/lib/maps/mapAssetRepository';

// -- Type Imports --
import type { AssemblyImage } from '@/lib/types/map';

/*
 * Resolves each assembly layer's source blob to an object-URL, keyed by content hash so shared layers reuse
 * one URL. URLs are revoked when the hash set changes or on unmount, so a removed layer never leaks. Returns
 * a hash -> url map; a layer whose blob has not resolved yet is simply absent until it does.
 */
export function useAssemblyTextures(images: AssemblyImage[]): Record<string, string> {
   const [urls, setUrls] = useState<Record<string, string>>({});
   // A stable key over the distinct hashes, so the effect re-runs only when the set actually changes.
   const hashKey = Array.from(new Set(images.map((image) => image.assetHash))).sort().join('|');

   useEffect(() => {
      const hashes = hashKey ? hashKey.split('|') : [];
      let cancelled = false;
      const created: string[] = [];
      void Promise.all(
         hashes.map(async (hash) => {
            const blob = await getMapBlob(hash);
            if (!blob) return null;
            const url = URL.createObjectURL(blob);
            created.push(url);
            return [hash, url] as const;
         }),
      ).then((entries) => {
         if (cancelled) {
            for (const url of created) URL.revokeObjectURL(url);
            return;
         }
         setUrls(Object.fromEntries(entries.filter((entry): entry is [string, string] => entry !== null)));
      });
      return () => {
         cancelled = true;
         for (const url of created) URL.revokeObjectURL(url);
      };
   }, [hashKey]);

   return urls;
}
