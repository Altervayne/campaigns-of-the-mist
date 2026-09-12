// -- Local Imports --
import { normalizeFullMap } from './normalizeFullMap';
import { reIdMapTree } from './reIdMapTree';
import { writeMapSubtree } from './mapCascade';
import { mintMapDrawerItem } from './mapDrawerItem';
import { applyImportedTags } from '@/lib/tags/tagPortability';
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Type Imports --
import type { FullMap } from '@/lib/types/map';
import type { ExportedTagChannel } from '@/lib/utils/export-import';

/*
 * Materializes an imported FULL_MAP tree into the map repositories as a fresh, independent copy, and mints its
 * drawer reference. The image bytes (shared covers/body + map backgrounds/layers) are already rehydrated by
 * `importFromFile` before this runs. A map references no external characters/notes/pdfs as first-class embeds -
 * a POI target may `cotm://` to one, but those are portals handled by broken-portal repair, not embeds - so
 * there is no `EmbeddedEntities` step here. A file's `tags` channel (location + map-item tag membership) re-applies
 * once the fresh ids are known.
 */

/**
 * Normalizes, re-ids, and persists an imported tree; mints its MAP drawer item in `parentFolderId` (drawer root
 * by default). When `tags` is present, re-points its location membership onto the fresh pin/region ids and its
 * whole-map membership onto the new drawer-item id, then reloads the tag library so new tags paint at once.
 * Returns the new root id.
 */
export async function importMapTree(tree: FullMap, parentFolderId: string | null = null, tags?: ExportedTagChannel): Promise<string> {
   const { tree: reIded, pinIdMap, regionIdMap } = reIdMapTree(normalizeFullMap(tree));
   const root = reIded.maps.find((node) => node.parentMapId === null)!;
   // A fresh import sorts as "just added" in the drawer and among root maps.
   root.order = Date.now();
   await writeMapSubtree(reIded);
   const item = await mintMapDrawerItem({ rootMapId: root.id, name: reIded.name, parentFolderId });

   if (tags) {
      // Location tags re-point onto the fresh pin/region ids; the whole-map drawer-item tag onto the minted item.
      const remap = new Map<string, string>();
      for (const [oldId, newId] of pinIdMap) remap.set(`mapLocation:${oldId}`, newId);
      for (const [oldId, newId] of regionIdMap) remap.set(`mapLocation:${oldId}`, newId);
      // A map export carries exactly one drawerItem entity (the map itself), so any drawerItem row holds its old id.
      const oldMapItemId = tags.assignments.find((assignment) => assignment.entityType === 'drawerItem')?.entityId;
      if (oldMapItemId) remap.set(`drawerItem:${oldMapItemId}`, item.id);
      await applyImportedTags(tags, remap);
      await useTagsStore.getState().actions.reload();
   }

   return root.id;
}
