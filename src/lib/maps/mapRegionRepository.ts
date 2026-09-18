// -- Library Imports --
import cuid from 'cuid';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { clampTextureScale } from '@/lib/maps/regionTexture';
import * as demoMapBackend from '@/lib/tutorial/demo/demoMapBackend';

// -- Type Imports --
import type { MapNode, MapRegion, RegionShape, RegionTarget, RegionTransform } from '@/lib/types/map';

/** A stored region row, possibly still in the legacy pre-union shape (a bare `childMapId`, no `target`). */
type StoredRegion = MapRegion & { childMapId?: string };

/*
 * Framework-agnostic data-access layer for map regions and the child maps they open. Pure persistence:
 * no React, no zustand, no toasts, no console. A region is a rectangle on a parent node that opens a child
 * node; the child is a normal `maps` row with `parentMapId` set, so it garbage-collects by reference like
 * any other map. Nothing outside this module (and `mapCascade`) touches `db.mapRegions`.
 *
 * A demo region (owned by the tutorial engine's in-memory backend, classified by a reverse index since
 * region ids are cuids) routes here to that backend, touching Dexie for NOTHING. A demo parent (the
 * sentinel prefix) routes a fresh region + child there too. Real ids are unchanged; demo regions never
 * enter `db.mapRegions`, so the whole-table readers exclude them inherently.
 */

/** Default name for a freshly created child map, until a rename UI exists. */
export const DEFAULT_CHILD_NAME = 'New area';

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
   if (demoMapBackend.ownsNode(parentMapId)) return demoMapBackend.createRegionWithChild(parentMapId, shape, transform, label, color);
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
         target: { kind: 'owned', childMapId: child.id },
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
 * Upgrades a legacy region row (`{ childMapId }`, no `target`) to the union in place, on read. Every
 * pre-union region owned its child, so the bare pointer becomes an owned target. An already-migrated row is
 * returned untouched. Map rows are live IndexedDB (not the localStorage migration), so this runs forever at
 * the read boundary rather than as a one-shot upgrade.
 */
export function normalizeRegionTarget(row: StoredRegion): MapRegion {
   if (row.target) return row;
   const { childMapId, ...rest } = row;
   return { ...rest, target: { kind: 'owned', childMapId: childMapId! } };
}

/**
 * Whether a stored region carries a usable `shape` + `transform` and a resolvable target. Regions are native
 * shape/transform now; any row lacking valid geometry or a target pointer (e.g. a disposable pre-shape test
 * row) is ignored on read, not converted.
 */
function hasValidGeometry(region: MapRegion): boolean {
   const t = region.transform;
   const target = region.target;
   const targetOk = target?.kind === 'owned' ? !!target.childMapId : target?.kind === 'link' ? !!target.mapId : false;
   return (
      targetOk && !!region.shape && typeof region.shape.kind === 'string' &&
      !!t && Number.isFinite(t.x) && Number.isFinite(t.y) && t.scaleX > 0 && t.scaleY > 0 && Number.isFinite(t.rotation)
   );
}

/** Loads a region by id, or `undefined` when absent or lacking valid geometry. */
export async function getRegion(id: string): Promise<MapRegion | undefined> {
   if (demoMapBackend.ownsRegion(id)) return demoMapBackend.getRegion(id);
   const row = await db.mapRegions.get(id);
   if (!row) return undefined;
   const region = normalizeRegionTarget(row);
   return hasValidGeometry(region) ? region : undefined;
}

/** Lists the geometry-valid regions drawn on `parentMapId`, oldest first (invalid rows are ignored). */
export async function listRegions(parentMapId: string): Promise<MapRegion[]> {
   if (demoMapBackend.ownsNode(parentMapId)) return demoMapBackend.listRegions(parentMapId);
   const regions = await db.mapRegions.where('parentMapId').equals(parentMapId).sortBy('createdAt');
   return regions.map(normalizeRegionTarget).filter(hasValidGeometry);
}

/** Patches a region's editable fields (name/description/cover/colour/texture/geometry), refreshing `updatedAt`. A no-op when absent. */
export async function updateRegion(id: string, patch: Partial<Pick<MapRegion, 'label' | 'body' | 'coverAssetHash' | 'color' | 'texture' | 'textureScale' | 'shape' | 'transform'>>): Promise<void> {
   if (demoMapBackend.ownsRegion(id)) return demoMapBackend.updateRegion(id, patch);
   // Clamp the texture scale to its valid range on the way in.
   const clamped = patch.textureScale === undefined ? patch : { ...patch, textureScale: clampTextureScale(patch.textureScale) };
   await db.mapRegions.update(id, { ...clamped, updatedAt: Date.now() });
}

/** Repoints a region at a new target (owned child or linked map), refreshing `updatedAt`. A no-op when absent. */
export async function setRegionTarget(id: string, target: RegionTarget): Promise<void> {
   if (demoMapBackend.ownsRegion(id)) return demoMapBackend.setRegionTarget(id, target);
   await db.mapRegions.update(id, { target, updatedAt: Date.now() });
}

/** Puts a region row verbatim (no id minting), for a reversible create's redo. Idempotent. */
export async function putRegionRow(region: MapRegion): Promise<void> {
   if (demoMapBackend.ownsNode(region.parentMapId)) return demoMapBackend.putRegionRow(region);
   await db.mapRegions.put(region);
}

/** Deletes a region row by id, without cascading its child subtree (the inverse of a fresh {@link putRegionRow}). Idempotent. */
export async function deleteRegionRow(id: string): Promise<void> {
   if (demoMapBackend.ownsRegion(id)) return demoMapBackend.deleteRegionRow(id);
   await db.mapRegions.delete(id);
}

/**
 * The OWNED region whose child map is `childMapId`, or `undefined`. A link region never owns a child (a linked
 * root has no owning region), so it is skipped. Keeps a child map's name in sync with its region label.
 */
export function getRegionByChild(childMapId: string): Promise<MapRegion | undefined> {
   if (demoMapBackend.ownsNode(childMapId)) return demoMapBackend.getRegionByChild(childMapId);
   return db.mapRegions
      .filter((row) => {
         const { target } = normalizeRegionTarget(row);
         return target.kind === 'owned' && target.childMapId === childMapId;
      })
      .first()
      .then((row) => (row ? normalizeRegionTarget(row) : undefined));
}

/** Lists EVERY region, for the reference scan / cascade collection. Reads the whole table (rare path). */
export async function listAllRegions(): Promise<MapRegion[]> {
   return (await db.mapRegions.toArray()).map(normalizeRegionTarget);
}

/** Deletes every region row (powers "Reset app"). */
export async function clearAllRegions(): Promise<void> {
   await db.mapRegions.clear();
}
