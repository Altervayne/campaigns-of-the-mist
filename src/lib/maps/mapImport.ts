// -- Local Imports --
import { normalizeFullMap } from './normalizeFullMap';
import { reIdMapTree } from './reIdMapTree';
import { writeMapSubtree } from './mapCascade';
import { mintMapDrawerItem } from './mapDrawerItem';

// -- Type Imports --
import type { FullMap } from '@/lib/types/map';

/*
 * Materializes an imported FULL_MAP tree into the map repositories as a fresh, independent copy, and mints its
 * drawer reference. The image bytes (shared covers/body + map backgrounds/layers) are already rehydrated by
 * `importFromFile` before this runs. A map references no external characters/notes/pdfs as first-class embeds -
 * a POI target may `cotm://` to one, but those are portals handled by broken-portal repair, not embeds - so
 * there is no `EmbeddedEntities` step here.
 */

/** Normalizes, re-ids, and persists an imported tree; mints its MAP drawer item in `parentFolderId` (drawer root by default). Returns the new root id. */
export async function importMapTree(tree: FullMap, parentFolderId: string | null = null): Promise<string> {
   const reIded = reIdMapTree(normalizeFullMap(tree));
   const root = reIded.maps.find((node) => node.parentMapId === null)!;
   // A fresh import sorts as "just added" in the drawer and among root maps.
   root.order = Date.now();
   await writeMapSubtree(reIded);
   await mintMapDrawerItem({ rootMapId: root.id, name: reIded.name, parentFolderId });
   return root.id;
}
