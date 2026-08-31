// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { getRegion } from './mapRegionRepository';

/*
 * Subtree cascade for the map tree. Deleting a node deletes its whole descendant subtree - every child
 * map plus the regions authored on any node in it - so no orphaned child rows or dangling regions survive.
 * Assets and tiles are NOT touched here: they garbage-collect by reference (a hash referenced by no
 * surviving `maps` row is reclaimed by the existing sweeps), so removing the rows is enough.
 */

/**
 * Collects `rootId` and every descendant map id by walking `parentMapId` breadth-first. A real parent id
 * indexes cleanly (only null-parent roots are absent from the index), so each level is one index query.
 */
export async function collectSubtreeMapIds(rootId: string): Promise<string[]> {
   const collected: string[] = [rootId];
   let frontier = [rootId];
   while (frontier.length > 0) {
      const children = await db.maps.where('parentMapId').anyOf(frontier).primaryKeys() as string[];
      const fresh = children.filter((id) => !collected.includes(id));
      collected.push(...fresh);
      frontier = fresh;
   }
   return collected;
}

/**
 * Deletes the subtree rooted at `rootId`: every map in it and every region authored on any of those maps,
 * in ONE transaction. Idempotent. The freed images/tiles are left for the reference-counted GC.
 */
export async function deleteMapSubtree(rootId: string): Promise<void> {
   const ids = await collectSubtreeMapIds(rootId);
   await db.transaction('rw', [db.maps, db.mapRegions], async () => {
      await db.mapRegions.where('parentMapId').anyOf(ids).delete();
      await db.maps.bulkDelete(ids);
   });
}

/**
 * Deletes a region AND the child subtree it opens: removes the region row, then the whole subtree rooted at
 * its child. A no-op when the region is already gone. Used when a user removes a region from a map.
 */
export async function deleteRegionAndChild(regionId: string): Promise<void> {
   const region = await getRegion(regionId);
   if (!region) return;
   await deleteMapSubtree(region.childMapId);
   await db.mapRegions.delete(regionId);
}
