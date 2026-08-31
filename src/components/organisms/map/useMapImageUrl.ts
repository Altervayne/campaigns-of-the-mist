// -- React Imports --
import { useEffect, useState } from 'react';

// -- Map Data Layer Imports --
import { getMapBlob } from '@/lib/maps/mapAssetRepository';

/*
 * Resolves a map image's content-addressed hash to an object-URL for the render layer, and revokes it
 * on change or unmount so a swapped or closed image never leaks. Never holds a decoded bitmap - the
 * browser owns decode/eviction off the `<img>`. Returns `null` until the blob resolves (or for a null
 * hash), so the caller can show its own placeholder.
 */
export function useMapImageUrl(hash: string | null): string | null {
   const [url, setUrl] = useState<string | null>(null);

   useEffect(() => {
      // A null hash needs no work: the reset to null happens in the previous hash's cleanup (and the
      // initial state is already null), so nothing is set synchronously in the effect body.
      if (!hash) return;
      let objectUrl: string | null = null;
      let cancelled = false;
      void getMapBlob(hash).then((blob) => {
         if (cancelled || !blob) return;
         objectUrl = URL.createObjectURL(blob);
         setUrl(objectUrl);
      });
      return () => {
         cancelled = true;
         if (objectUrl) URL.revokeObjectURL(objectUrl);
         setUrl(null);
      };
   }, [hash]);

   return url;
}
