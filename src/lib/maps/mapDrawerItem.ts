// -- Drawer Data Layer Imports --
import { createItem, deleteItem, getItem, getMapItemIdMap, renameItem } from '@/lib/drawer/drawerRepository';

// -- Map Data Layer Imports --
import { getMap } from './mapRepository';
import { deleteMapSubtree, isMapSubtreeEmpty } from './mapCascade';

// -- Store Imports --
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';
import { useDrawerStore } from '@/lib/stores/drawerStore';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { MapReferenceContent } from '@/lib/types/drawer';

/*
 * The glue between a map tree and its drawer item. A map is a first-class drawer item from creation, but the
 * item is a REFERENCE (`content = { rootMapId }`), never a serialized copy: the durable source stays in
 * `db.maps` / `db.mapRegions` / `db.mapPins`. This module owns minting that reference, keeping its
 * denormalized name/date in sync with the root node, discarding a blank scratch map, and the reference-aware
 * delete (which reaps the whole subtree, unlike the generic item delete). Pure logic over the repositories.
 */

/** Reloads the browse folder view when the drawer is open, so a name/date/list change shows at once. */
export function reloadDrawerIfOpen(): void {
   if (useAppGeneralStateStore.getState().isDrawerOpen) {
      void useDrawerStore.getState().actions.reloadCurrentFolder();
   }
}

/**
 * Mints the `MAP` reference item for a freshly created root map, in the current drawer folder (root fallback),
 * so a map is a drawer citizen from creation - closing its tab parks it rather than losing it. `game` is
 * `NEUTRAL` (maps are game-agnostic); the name is the denormalized copy of `db.maps.name` (the authority).
 */
export function mintMapDrawerItem(input: { rootMapId: string; name: string; parentFolderId: string | null }): Promise<DrawerItemRecord> {
   const content: MapReferenceContent = { rootMapId: input.rootMapId };
   return createItem({ name: input.name, game: 'NEUTRAL', type: 'MAP', content, parentFolderId: input.parentFolderId });
}

/**
 * Syncs the `MAP` item's denormalized name (and `updatedAt`) from a ROOT rename. `db.maps.name` is the single
 * source; the item name is a synced copy. A no-op when no item references `rootMapId` (the item may have been
 * discarded). Reloads the drawer when it is open.
 */
export async function syncMapItemName(rootMapId: string, name: string): Promise<void> {
   const itemId = (await getMapItemIdMap()).get(rootMapId);
   if (!itemId) return;
   await renameItem(itemId, name);
   reloadDrawerIfOpen();
}

/**
 * Park-time reconcile of the `MAP` item's name/date from the FRESH root node (one write per close). The item's
 * `updatedAt` then reflects the last rename/close - accepted drift: a parked-then-idle map's "last edited"
 * does not track in-tab region edits. A no-op when the node or its item is gone.
 */
export async function reconcileMapItemOnPark(rootMapId: string): Promise<void> {
   const [node, itemId] = await Promise.all([getMap(rootMapId), getMapItemIdMap().then((map) => map.get(rootMapId))]);
   if (!node || !itemId) return;
   await renameItem(itemId, node.name);
   reloadDrawerIfOpen();
}

/**
 * Discards a blank scratch map ENTIRELY (subtree + its drawer item) when the whole subtree is empty, so a
 * closed-but-untouched "New map" tab never lingers as clutter. Returns whether it discarded. The caller must
 * skip this while an image import is in flight (an in-flight import could read pre-image state and wrongly
 * discard). Reloads the drawer when it is open.
 */
export async function discardMapScratchIfEmpty(rootMapId: string): Promise<boolean> {
   if (!(await isMapSubtreeEmpty(rootMapId))) return false;
   const itemId = (await getMapItemIdMap()).get(rootMapId);
   await deleteMapSubtree(rootMapId);
   if (itemId) await deleteItem(itemId);
   reloadDrawerIfOpen();
   return true;
}

/**
 * The reference-aware delete for a `MAP` drawer item: reaps the whole map subtree (`db.maps` + regions + pins
 * + tag joins) AND the drawer item row, so no orphaned map rows survive. Intentionally NON-undoable - the
 * generic item-delete undo would restore only the item row, stranding the map aggregate. Idempotent on the
 * item (guards against a since-removed row). Reloads the drawer when it is open.
 */
export async function deleteMapDrawerItem(rootMapId: string, drawerItemId: string): Promise<void> {
   await deleteMapSubtree(rootMapId);
   if (await getItem(drawerItemId)) await deleteItem(drawerItemId);
   reloadDrawerIfOpen();
}
