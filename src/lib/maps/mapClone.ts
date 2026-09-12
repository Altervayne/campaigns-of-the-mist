// -- Local Imports --
import { snapshotMapSubtree, writeMapSubtree } from './mapCascade';
import { normalizeFullMap } from './normalizeFullMap';
import { reIdMapTree } from './reIdMapTree';
import { mintMapDrawerItem } from './mapDrawerItem';

// -- Type Imports --
import type { FullMap } from '@/lib/types/map';

/*
 * Deep-copies a map subtree with ALL-fresh ids and mints a new drawer item, backing Save-As / Duplicate.
 * `reIdMapTree` + `writeMapSubtree` are the shared substrate; a future extract/link feature composes the same
 * two over a child subtree (setting the extracted root's parentMapId). Assets are NOT copied: both trees live
 * on the same machine and share the content-addressed `mapAssets`/`assets` rows (dedup by hash), so both keep
 * them alive for the GC. The tile-status reset in `normalizeFullMap` is harmless here - the same source hash
 * already has tiles, so a `pending` status just makes the first open resume (a no-op when tiles exist).
 */

/** Clones the tree rooted at `rootId` (name suffixed " (copy)") into `parentFolderId`. Returns the new root id. */
export async function cloneMapSubtree(rootId: string, parentFolderId: string | null): Promise<string> {
   const snapshot = await snapshotMapSubtree(rootId);
   if (!snapshot) throw new Error(`Map ${rootId} not found.`);
   const root = snapshot.maps.find((node) => node.id === rootId)!;
   const tree: FullMap = { rootId, name: `${root.name} (copy)`, maps: snapshot.maps, regions: snapshot.regions, pins: snapshot.pins };

   const { tree: reIded } = reIdMapTree(normalizeFullMap(tree));
   const newRoot = reIded.maps.find((node) => node.parentMapId === null)!;
   newRoot.order = Date.now();
   // `db.maps.name` is the authority the drawer item syncs from, so the " (copy)" suffix lands on the node too.
   newRoot.name = reIded.name;
   await writeMapSubtree(reIded);
   await mintMapDrawerItem({ rootMapId: newRoot.id, name: reIded.name, parentFolderId });
   return newRoot.id;
}
