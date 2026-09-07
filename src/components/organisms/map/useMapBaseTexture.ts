// -- React Imports --
import { useEffect, useState } from 'react';

// -- Map Data Layer Imports --
import { getMapBlob } from '@/lib/maps/mapAssetRepository';
import { getMapTileBlob } from '@/lib/maps/mapTileRepository';
import { overviewKey } from '@/lib/maps/mapTiling';
import { rememberBaseBlob, rememberBaseBitmap } from '@/lib/maps/mapBaseTextureCache';

// -- Type Imports --
import type { MapNode } from '@/lib/types/map';

/*
 * Resolves a map's BASE texture to an object-URL for the render layer, revoking it on change/unmount so a
 * swapped or closed image never leaks. The base is the whole source for a common-case map, but for an
 * oversized (tiled) map it is the small OVERVIEW - never the gigapixel source - so the resident texture
 * stays cheap. `url` is `null` until the blob resolves (or before an image exists); `ready` flips true only
 * once that texture is DECODED (paint-ready), so the surface can hold its spinner over the world layer until
 * the image can actually paint - no blank frame between spinner-gone and image-shown. A missing blob or a
 * decode failure still resolves `ready` so the surface never hangs on the spinner.
 */
export function useMapBaseTexture(map: MapNode): { url: string | null; ready: boolean } {
   const hash = map.imageAssetHash;
   const tiled = !!map.tileset;
   const [url, setUrl] = useState<string | null>(null);
   const [ready, setReady] = useState(false);

   useEffect(() => {
      if (!hash) return; // reset handled by the previous effect's cleanup (+ initial null / not-ready)
      let objectUrl: string | null = null;
      let cancelled = false;
      const fetchBlob = tiled ? getMapTileBlob(overviewKey(hash)) : getMapBlob(hash);
      void fetchBlob.then((blob) => {
         if (cancelled) return;
         if (!blob) { setReady(true); return; } // no texture to paint; reveal rather than spin forever
         // Keep the decoded bytes on hand so a node swap can freeze this level without a re-fetch.
         rememberBaseBlob(hash, tiled, blob);
         objectUrl = URL.createObjectURL(blob);
         setUrl(objectUrl);
         const finishReady = () => { if (!cancelled) setReady(true); };
         if (typeof createImageBitmap === 'function') {
            // Decode to an ImageBitmap: it flips `ready` AND retains the decoded pixels, so a later node swap
            // freezes this level from an already-decoded source (a synchronous canvas paint, no re-decode flash).
            createImageBitmap(blob).then(
               (bitmap) => {
                  if (cancelled) { bitmap.close(); return; }
                  rememberBaseBitmap(hash, tiled, bitmap);
                  setReady(true);
               },
               finishReady, // decode failed; reveal the element rather than hang (freeze degrades to the <img> path)
            );
         } else {
            const probe = new Image();
            probe.src = objectUrl;
            probe.decode().then(finishReady, finishReady); // decode failed; reveal rather than hang
         }
      });
      return () => {
         cancelled = true;
         if (objectUrl) URL.revokeObjectURL(objectUrl);
         setUrl(null);
         setReady(false);
      };
   }, [hash, tiled]);

   return { url, ready };
}
