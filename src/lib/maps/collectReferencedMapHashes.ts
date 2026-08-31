// -- Local Imports --
import { listAllMaps } from './mapRepository';

/*
 * The "mark" side of map-image garbage collection: a parallel of `collectReferencedPdfHashes`,
 * against `mapAssets` only. A map image hash is referenced from exactly one root - a `maps` row's
 * `imageAssetHash` - and nowhere else (a map is not yet a drawer aggregate). Re-importing an image
 * orphans the old hash, which the sweep reclaims after the grace window.
 */

/**
 * Collects every map image hash currently referenced by a map node. Anything in `mapAssets` NOT in
 * this set is an orphan candidate for the sweep (subject to the grace window).
 */
export async function collectReferencedMapHashes(): Promise<Set<string>> {
   const referenced = new Set<string>();
   const maps = await listAllMaps();
   // A map with no image yet (null hash) references no blob, so it never joins the string set.
   for (const map of maps) if (map.imageAssetHash) referenced.add(map.imageAssetHash);
   return referenced;
}
