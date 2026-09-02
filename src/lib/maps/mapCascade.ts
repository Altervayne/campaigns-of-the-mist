// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { getRegion } from './mapRegionRepository';
import { listAssignmentsForEntities, reapEntityAssignmentsBulk, restoreAssignments } from '@/lib/tags/tagRepository';

// -- Type Imports --
import type { MapNode, MapPin, MapRegion } from '@/lib/types/map';
import type { TagAssignmentRecord } from '@/lib/tags/tagRecords';

/*
 * Subtree cascade for the map tree. Deleting a node deletes its whole descendant subtree - every child
 * map, the regions authored on any node in it, AND every pin on those nodes - plus the `mapLocation` tag
 * assignments of BOTH regions and pins (both are places on the join) - so no orphaned rows or dangling tag
 * links survive. Assets and tiles (incl. place cover images) are NOT touched here: they garbage-collect by
 * reference (a hash referenced by no surviving row is reclaimed by the existing sweeps), so removing the
 * rows is enough.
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
   await db.transaction('rw', [db.maps, db.mapRegions, db.mapPins, db.tagAssignments], async () => {
      // Reap the places' tag assignments before their rows (both POI ids and region ids are `mapLocation` entityIds).
      const pinIds = (await db.mapPins.where('mapId').anyOf(ids).primaryKeys()) as string[];
      const regionIds = (await db.mapRegions.where('parentMapId').anyOf(ids).primaryKeys()) as string[];
      await reapEntityAssignmentsBulk('mapLocation', [...pinIds, ...regionIds]);
      await db.mapPins.where('mapId').anyOf(ids).delete();
      await db.mapRegions.where('parentMapId').anyOf(ids).delete();
      await db.maps.bulkDelete(ids);
   });
}

/**
 * Deletes a region AND the child subtree it opens: reaps the region's own tag assignments, removes the
 * region row, then the whole subtree rooted at its child. A no-op when the region is already gone.
 */
export async function deleteRegionAndChild(regionId: string): Promise<void> {
   const region = await getRegion(regionId);
   if (!region) return;
   await deleteMapSubtree(region.childMapId);
   await db.transaction('rw', [db.mapRegions, db.tagAssignments], async () => {
      await reapEntityAssignmentsBulk('mapLocation', [regionId]);
      await db.mapRegions.delete(regionId);
   });
}

/** A verbatim capture of a region, its whole child subtree, and every place's tag assignments (delete-undo). */
export interface RegionSubtreeSnapshot {
   /** The deleted region row (drawn on the parent, outside the subtree). */
   region: MapRegion;
   /** Every `maps` row in the child subtree. */
   maps: MapNode[];
   /** Every region authored on a subtree node (the region's descendants; excludes the region itself). */
   regions: MapRegion[];
   /** Every pin on a subtree node. */
   pins: MapPin[];
   /** The `mapLocation` assignments of the region, its descendant regions, and every subtree pin. */
   assignments: TagAssignmentRecord[];
}

/**
 * Captures everything {@link deleteRegionAndChild} would remove, BEFORE removing it: the region, its whole
 * child subtree (maps + descendant regions + pins), and the `mapLocation` tag assignments of every place in
 * it. Returns `null` when the region is already gone. The capture is verbatim so {@link restoreRegionSubtree}
 * revives it id-stable.
 */
export async function snapshotRegionSubtree(regionId: string): Promise<RegionSubtreeSnapshot | null> {
   const region = await getRegion(regionId);
   if (!region) return null;
   const subtreeIds = await collectSubtreeMapIds(region.childMapId);
   const [maps, regions, pins] = await Promise.all([
      db.maps.where('id').anyOf(subtreeIds).toArray(),
      db.mapRegions.where('parentMapId').anyOf(subtreeIds).toArray(),
      db.mapPins.where('mapId').anyOf(subtreeIds).toArray(),
   ]);
   const placeIds = [region.id, ...regions.map((entry) => entry.id), ...pins.map((pin) => pin.id)];
   const assignments = await listAssignmentsForEntities('mapLocation', placeIds);
   return { region, maps, regions, pins, assignments };
}

/**
 * Re-inserts a captured region subtree verbatim in ONE transaction (the inverse of a cascade delete): every
 * map, every region (descendants + the region itself), every pin, and every tag assignment. Id-stable, so
 * redo and any later commands referencing those ids stay valid. Idempotent.
 */
export function restoreRegionSubtree(snapshot: RegionSubtreeSnapshot): Promise<void> {
   return db.transaction('rw', [db.maps, db.mapRegions, db.mapPins, db.tagAssignments], async () => {
      await db.maps.bulkPut(snapshot.maps);
      await db.mapRegions.bulkPut([...snapshot.regions, snapshot.region]);
      await db.mapPins.bulkPut(snapshot.pins);
      await restoreAssignments(snapshot.assignments);
   });
}
