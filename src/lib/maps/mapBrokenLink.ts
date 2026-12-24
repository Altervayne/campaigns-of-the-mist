// -- Data Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';

// -- Map Data Imports --
import { createMap, getMap } from './mapRepository';
import { listAllRegions } from './listAllPlaces';
import { DEFAULT_CHILD_NAME, getRegion, setRegionTarget } from './mapRegionRepository';
import { linkMapToRegion } from './mapExtractLink';
import { MapRepositoryError } from './mapErrors';

// -- Type Imports --
import type { MapNode, MapRegion } from '@/lib/types/map';

/*
 * Broken-link detection + repair for map regions. A link region's `target.mapId` points at a standalone map's
 * root; that map can be deleted from the drawer, leaving the link dangling. This module supplies the primitives
 * 3b's repair surfaces (in-region chip, Navigator) build on: resolve/detect a dangling link, and the two repairs
 * (re-point at another map, or convert back to a fresh owned area). Pure reads/writes over the repositories.
 */

/**
 * Resolves a link region's target to its root {@link MapNode}, or `null` when it does not point at a live root:
 * the region is not a link, the target row is gone, or the target is no longer a root (a link may target only a
 * standalone root). A non-link region resolves to `null` (it owns a child, it is not a link to resolve).
 */
export async function resolveLinkTarget(region: MapRegion): Promise<MapNode | null> {
   if (region.target.kind !== 'link') return null;
   const node = await getMap(region.target.mapId);
   if (!node || node.parentMapId !== null) return null;
   return node;
}

/** Whether `region` is a LINK region whose target no longer resolves to a live root map (a dangling link). */
export async function isLinkBroken(region: MapRegion): Promise<boolean> {
   if (region.target.kind !== 'link') return false;
   return (await resolveLinkTarget(region)) === null;
}

/** Every link region across all maps whose target no longer resolves, for the app-wide (Navigator) repair surface. */
export async function listBrokenLinkRegions(): Promise<MapRegion[]> {
   const broken: MapRegion[] = [];
   for (const region of await listAllRegions()) {
      if (await isLinkBroken(region)) broken.push(region);
   }
   return broken;
}

/**
 * Re-points a broken link region at the standalone map `newMapId`, cycle-checked. Delegates to
 * {@link linkMapToRegion}, so the target-must-be-a-root and no-loop guards apply. Throws when the region is absent
 * or is not a link (an owned region is not a broken link to repair).
 */
export async function fixBrokenLink(regionId: string, newMapId: string): Promise<void> {
   const region = await getRegion(regionId);
   if (!region) throw new MapRepositoryError(`Region ${regionId} not found.`);
   if (region.target.kind !== 'link') throw new MapRepositoryError(`Region ${regionId} is not a link.`);
   await linkMapToRegion(regionId, newMapId);
}

/**
 * Converts a link region back into a normal owned region by minting a fresh EMPTY child map on the host node and
 * pointing the region at it (the inverse of extract). The region then behaves like any owned area again - a fresh
 * place to author. Throws when the region is absent or is not a link.
 */
export async function convertLinkToOwned(regionId: string): Promise<void> {
   const region = await getRegion(regionId);
   if (!region) throw new MapRepositoryError(`Region ${regionId} not found.`);
   if (region.target.kind !== 'link') throw new MapRepositoryError(`Region ${regionId} is not a link.`);
   const hostId = region.parentMapId;
   await db.transaction('rw', [db.maps, db.mapRegions], async () => {
      const child = await createMap({ name: DEFAULT_CHILD_NAME, parentMapId: hostId });
      await setRegionTarget(regionId, { kind: 'owned', childMapId: child.id });
   });
}
