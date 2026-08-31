// -- Library Imports --
import cuid from 'cuid';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';

// -- Type Imports --
import type { MapNode, MapRegion, MapRegionBounds } from '@/lib/types/map';

/*
 * Framework-agnostic data-access layer for map regions and the child maps they open. Pure persistence:
 * no React, no zustand, no toasts, no console. A region is a rectangle on a parent node that opens a child
 * node; the child is a normal `maps` row with `parentMapId` set, so it garbage-collects by reference like
 * any other map. Nothing outside this module (and `mapCascade`) touches `db.mapRegions`.
 */

/** Default name for a freshly created child map, until a rename UI exists. */
const DEFAULT_CHILD_NAME = 'New area';

/**
 * Creates a region on `parentMapId` AND its empty child map in ONE transaction, so a region never exists
 * without its child (nor a child without its region). The child starts image-less and shows the import
 * empty-state when first entered. Returns both rows.
 */
export function createRegionWithChild(
   parentMapId: string,
   bounds: MapRegionBounds,
   label = '',
): Promise<{ region: MapRegion; child: MapNode }> {
   return db.transaction('rw', [db.maps, db.mapRegions], async () => {
      const now = Date.now();
      const child: MapNode = {
         id: cuid(),
         parentMapId,
         name: DEFAULT_CHILD_NAME,
         imageAssetHash: null,
         dims: null,
         tileset: null,
         viewport: null,
         order: now,
         createdAt: now,
         updatedAt: now,
      };
      const region: MapRegion = {
         id: cuid(),
         parentMapId,
         childMapId: child.id,
         bounds,
         label,
         createdAt: now,
         updatedAt: now,
      };
      await db.maps.add(child);
      await db.mapRegions.add(region);
      return { region, child };
   });
}

/** Loads a region by id, or `undefined` when absent. */
export function getRegion(id: string): Promise<MapRegion | undefined> {
   return db.mapRegions.get(id);
}

/** Lists every region drawn on `parentMapId`, oldest first. */
export function listRegions(parentMapId: string): Promise<MapRegion[]> {
   return db.mapRegions.where('parentMapId').equals(parentMapId).sortBy('createdAt');
}

/** Patches a region's label and/or bounds, refreshing `updatedAt`. A no-op when absent. */
export async function updateRegion(id: string, patch: Partial<Pick<MapRegion, 'label' | 'bounds'>>): Promise<void> {
   await db.mapRegions.update(id, { ...patch, updatedAt: Date.now() });
}

/** Lists EVERY region, for the reference scan / cascade collection. Reads the whole table (rare path). */
export function listAllRegions(): Promise<MapRegion[]> {
   return db.mapRegions.toArray();
}

/** Deletes every region row (powers "Reset app"). */
export async function clearAllRegions(): Promise<void> {
   await db.mapRegions.clear();
}
