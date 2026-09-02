// -- Library Imports --
import cuid from 'cuid';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { clampTextureScale } from '@/lib/maps/regionTexture';

// -- Type Imports --
import type { MapNode, MapRegion, RegionShape, RegionTransform } from '@/lib/types/map';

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
   shape: RegionShape,
   transform: RegionTransform,
   label = '',
   color?: string,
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
         shape,
         transform,
         label,
         createdAt: now,
         updatedAt: now,
         ...(color ? { color } : {}),
      };
      await db.maps.add(child);
      await db.mapRegions.add(region);
      return { region, child };
   });
}

/**
 * Whether a stored region carries a usable `shape` + `transform`. Regions are native shape/transform now;
 * any row lacking valid geometry (e.g. a disposable pre-shape test row) is ignored on read, not converted.
 */
function hasValidGeometry(region: MapRegion): boolean {
   const t = region.transform;
   return (
      !!region.shape && typeof region.shape.kind === 'string' &&
      !!t && Number.isFinite(t.x) && Number.isFinite(t.y) && t.scaleX > 0 && t.scaleY > 0 && Number.isFinite(t.rotation)
   );
}

/** Loads a region by id, or `undefined` when absent or lacking valid geometry. */
export async function getRegion(id: string): Promise<MapRegion | undefined> {
   const region = await db.mapRegions.get(id);
   return region && hasValidGeometry(region) ? region : undefined;
}

/** Lists the geometry-valid regions drawn on `parentMapId`, oldest first (invalid rows are ignored). */
export async function listRegions(parentMapId: string): Promise<MapRegion[]> {
   const regions = await db.mapRegions.where('parentMapId').equals(parentMapId).sortBy('createdAt');
   return regions.filter(hasValidGeometry);
}

/** Patches a region's editable fields (name/description/cover/colour/texture/geometry), refreshing `updatedAt`. A no-op when absent. */
export async function updateRegion(id: string, patch: Partial<Pick<MapRegion, 'label' | 'body' | 'coverAssetHash' | 'color' | 'texture' | 'textureScale' | 'shape' | 'transform'>>): Promise<void> {
   // Clamp the texture scale to its valid range on the way in.
   const clamped = patch.textureScale === undefined ? patch : { ...patch, textureScale: clampTextureScale(patch.textureScale) };
   await db.mapRegions.update(id, { ...clamped, updatedAt: Date.now() });
}

/** Puts a region row verbatim (no id minting), for a reversible create's redo. Idempotent. */
export async function putRegionRow(region: MapRegion): Promise<void> {
   await db.mapRegions.put(region);
}

/** Deletes a region row by id, without cascading its child subtree (the inverse of a fresh {@link putRegionRow}). Idempotent. */
export async function deleteRegionRow(id: string): Promise<void> {
   await db.mapRegions.delete(id);
}

/** The region whose child map is `childMapId`, or `undefined`. Keeps a child map's name in sync with its region label. */
export function getRegionByChild(childMapId: string): Promise<MapRegion | undefined> {
   return db.mapRegions.filter((region) => region.childMapId === childMapId).first();
}

/** Lists EVERY region, for the reference scan / cascade collection. Reads the whole table (rare path). */
export function listAllRegions(): Promise<MapRegion[]> {
   return db.mapRegions.toArray();
}

/** Deletes every region row (powers "Reset app"). */
export async function clearAllRegions(): Promise<void> {
   await db.mapRegions.clear();
}
