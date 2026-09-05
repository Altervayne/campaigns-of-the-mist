// -- Local Imports --
import { collectNoteAssetHashes } from '@/lib/notes/noteAssets';

// -- Type Imports --
import type { FullMap } from '@/lib/types/map';

/*
 * The in-hand-tree asset collectors for a map export - the two DIFFERENT stores a map touches:
 *   - the SHARED `assets` store (region/POI covers + body inline images), ridden by the envelope's `assets`
 *   - the MAP `mapAssets` store (node backgrounds + assembly layer sources), ridden by `mapAssets`
 * Conflating them writes bytes to the wrong table on import, so they stay two functions.
 */

/**
 * Collects the SHARED-store asset hashes a map tree references: every region/POI cover, plus every inline image
 * in a region/POI body. Reuses the note-image grammar rather than a second `asset:` regex. Body-image GC
 * coverage is deferred until bodies gain an image-insert affordance; collecting them here is faithful and
 * future-proof regardless.
 */
export function collectSharedAssetIdsFromTree(tree: FullMap): Set<string> {
   const ids = new Set<string>();
   for (const region of tree.regions) {
      if (region.coverAssetHash) ids.add(region.coverAssetHash);
      if (region.body) for (const hash of collectNoteAssetHashes(region.body)) ids.add(hash);
   }
   for (const pin of tree.pins) {
      if (pin.kind !== 'poi') continue;
      if (pin.coverAssetHash) ids.add(pin.coverAssetHash);
      if (pin.body) for (const hash of collectNoteAssetHashes(pin.body)) ids.add(hash);
   }
   return ids;
}

/** Collects the MAP-store image hashes a tree references: every node background + every assembly layer source. */
export function collectMapImageHashesFromTree(tree: FullMap): Set<string> {
   const ids = new Set<string>();
   for (const node of tree.maps) {
      if (node.imageAssetHash) ids.add(node.imageAssetHash);
      if (node.assembly) for (const layer of node.assembly.images) ids.add(layer.assetHash);
   }
   return ids;
}
