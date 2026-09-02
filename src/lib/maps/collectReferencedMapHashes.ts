// -- Local Imports --
import { listAllMaps } from './mapRepository';

/*
 * The "mark" side of map-image garbage collection: a parallel of `collectReferencedPdfHashes`,
 * against `mapAssets` only. A map image hash is referenced from exactly one root - a `maps` row's
 * `imageAssetHash` (the baked background) plus every `assembly` source layer's `assetHash` (the retained,
 * re-editable sources). Re-importing an image or removing a layer orphans the old hash, which the sweep
 * reclaims after the grace window.
 */

/**
 * Collects every map image hash currently referenced by a map node. Anything in `mapAssets` NOT in
 * this set is an orphan candidate for the sweep (subject to the grace window).
 */
export async function collectReferencedMapHashes(): Promise<Set<string>> {
   const referenced = new Set<string>();
   const maps = await listAllMaps();
   for (const map of maps) {
      // A map with no image yet (null hash) references no blob, so it never joins the string set.
      if (map.imageAssetHash) referenced.add(map.imageAssetHash);
      // Assembly source layers are RETAINED so the bake stays re-editable; keep their bytes from the sweep.
      if (map.assembly) for (const layer of map.assembly.images) referenced.add(layer.assetHash);
   }
   return referenced;
}
