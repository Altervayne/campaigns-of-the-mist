// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { getRegion } from './mapRegionRepository';
import { listAssignmentsForEntities, reapEntityAssignmentsBulk, restoreAssignments } from '@/lib/tags/tagRepository';
import * as demoMapBackend from '@/lib/tutorial/demo/demoMapBackend';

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
 *
 * A demo subtree (owned by the tutorial engine's in-memory backend, classified by the sentinel prefix on the
 * root/parent id, or the reverse index on a region id) routes here to that backend, touching Dexie for
 * NOTHING. A demo tree never spans into real Dexie, so branching on the root/region id keeps a whole scan or
 * cascade in memory. Real ids are unchanged.
 */

/**
 * Collects `rootId` and every descendant map id by walking `parentMapId` breadth-first. A real parent id
 * indexes cleanly (only null-parent roots are absent from the index), so each level is one index query.
 */
export async function collectSubtreeMapIds(rootId: string): Promise<string[]> {
   if (demoMapBackend.ownsNode(rootId)) return demoMapBackend.collectSubtreeMapIds(rootId);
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
   if (demoMapBackend.ownsNode(rootId)) return demoMapBackend.deleteMapSubtree(rootId);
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
 * Whether the subtree rooted at `rootId` holds no authored content at all: no node carries an image
 * (`imageAssetHash`) or a source assembly, and there are zero regions and zero pins across the WHOLE subtree.
 * Backs the empty-scratch discard, which reaps a blank "New map" tab so it never lingers as drawer clutter.
 */
export async function isMapSubtreeEmpty(rootId: string): Promise<boolean> {
   if (demoMapBackend.ownsNode(rootId)) return demoMapBackend.isMapSubtreeEmpty(rootId);
   const ids = await collectSubtreeMapIds(rootId);
   const nodes = await db.maps.where('id').anyOf(ids).toArray();
   if (nodes.some((node) => node.imageAssetHash || node.assembly)) return false;
   if ((await db.mapRegions.where('parentMapId').anyOf(ids).count()) > 0) return false;
   return (await db.mapPins.where('mapId').anyOf(ids).count()) === 0;
}

/**
 * Deletes a region AND, for an OWNED region, the child subtree it opens: reaps the region's own tag
 * assignments and removes the region row, plus the whole subtree rooted at its child. A LINK region owns no
 * subtree - the linked map is an independent drawer citizen - so only its own row and joins go. A no-op when
 * the region is already gone.
 */
export async function deleteRegionAndChild(regionId: string): Promise<void> {
   if (demoMapBackend.ownsRegion(regionId)) return demoMapBackend.deleteRegionAndChild(regionId);
   const region = await getRegion(regionId);
   if (!region) return;
   if (region.target.kind === 'owned') await deleteMapSubtree(region.target.childMapId);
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
   if (demoMapBackend.ownsRegion(regionId)) {
      const snapshot = await demoMapBackend.snapshotRegionSubtree(regionId);
      // Demo places carry no tag joins, so the capture has no assignments.
      return snapshot ? { ...snapshot, assignments: [] } : null;
   }
   const region = await getRegion(regionId);
   if (!region) return null;
   if (region.target.kind !== 'owned') {
      // A link region owns no subtree; capture only its own row and tag joins.
      const assignments = await listAssignmentsForEntities('mapLocation', [region.id]);
      return { region, maps: [], regions: [], pins: [], assignments };
   }
   const subtreeIds = await collectSubtreeMapIds(region.target.childMapId);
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
   if (demoMapBackend.ownsNode(snapshot.region.parentMapId)) return demoMapBackend.restoreRegionSubtree(snapshot);
   return db.transaction('rw', [db.maps, db.mapRegions, db.mapPins, db.tagAssignments], async () => {
      await db.maps.bulkPut(snapshot.maps);
      await db.mapRegions.bulkPut([...snapshot.regions, snapshot.region]);
      await db.mapPins.bulkPut(snapshot.pins);
      await restoreAssignments(snapshot.assignments);
   });
}

/**
 * A verbatim capture of a whole map subtree ROOTED at a node: the root node, its descendants, and the regions
 * and pins on any of them. Excludes tag assignments by design (map tag joins do not travel). Backs export,
 * clone, and the update-in-place retained snapshot.
 */
export interface MapTreeSnapshot {
   maps: MapNode[];
   regions: MapRegion[];
   pins: MapPin[];
}

/**
 * Captures the subtree rooted at `rootId` (root + descendants + their regions + pins), or `null` when the root
 * node is absent. A sibling of {@link snapshotRegionSubtree} minus the parent region and the tag assignments.
 */
export async function snapshotMapSubtree(rootId: string): Promise<MapTreeSnapshot | null> {
   const ids = await collectSubtreeMapIds(rootId);
   const [maps, regions, pins] = await Promise.all([
      db.maps.where('id').anyOf(ids).toArray(),
      db.mapRegions.where('parentMapId').anyOf(ids).toArray(),
      db.mapPins.where('mapId').anyOf(ids).toArray(),
   ]);
   if (!maps.some((node) => node.id === rootId)) return null;
   return { maps, regions, pins };
}

/** Writes a subtree verbatim (bulkPut across maps/mapRegions/mapPins) in ONE transaction. Idempotent. */
export function writeMapSubtree(snapshot: MapTreeSnapshot): Promise<void> {
   return db.transaction('rw', [db.maps, db.mapRegions, db.mapPins], async () => {
      await db.maps.bulkPut(snapshot.maps);
      await db.mapRegions.bulkPut(snapshot.regions);
      await db.mapPins.bulkPut(snapshot.pins);
   });
}

/**
 * Replaces the subtree rooted at `rootId`: reaps the old subtree (rows + the `mapLocation` joins of its regions
 * and pins, like {@link deleteMapSubtree}), then writes `snapshot`, in ONE transaction. For update-in-place.
 */
export function replaceMapSubtree(rootId: string, snapshot: MapTreeSnapshot): Promise<void> {
   return db.transaction('rw', [db.maps, db.mapRegions, db.mapPins, db.tagAssignments], async () => {
      const ids = await collectSubtreeMapIds(rootId);
      const pinIds = (await db.mapPins.where('mapId').anyOf(ids).primaryKeys()) as string[];
      const regionIds = (await db.mapRegions.where('parentMapId').anyOf(ids).primaryKeys()) as string[];
      await reapEntityAssignmentsBulk('mapLocation', [...pinIds, ...regionIds]);
      await db.mapPins.where('mapId').anyOf(ids).delete();
      await db.mapRegions.where('parentMapId').anyOf(ids).delete();
      await db.maps.bulkDelete(ids);
      await db.maps.bulkPut(snapshot.maps);
      await db.mapRegions.bulkPut(snapshot.regions);
      await db.mapPins.bulkPut(snapshot.pins);
   });
}
