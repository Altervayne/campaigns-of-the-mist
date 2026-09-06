// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createMap, deleteMap, getMap } from './mapRepository';
import { createRegionWithChild, getRegion } from './mapRegionRepository';
import { linkMapToRegion } from './mapExtractLink';
import { convertLinkToOwned, fixBrokenLink, isLinkBroken, listBrokenLinkRegions, resolveLinkTarget } from './mapBrokenLink';
import { isMapSubtreeEmpty } from './mapCascade';
import { MapLinkCycleError } from './mapErrors';

// -- Type Imports --
import type { RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * Broken-link detection + repair against fake-indexeddb. A link whose standalone target is deleted dangles; these
 * cover detecting it (resolver + predicate + app-wide scan) and the two repairs: re-point at another map
 * (cycle-checked) and convert back to a fresh owned area.
 */

const SHAPE: RegionShape = { kind: 'rect' };
const xf = (x: number, y: number, w: number, h: number): RegionTransform => ({ x, y, scaleX: w, scaleY: h, rotation: 0 });

beforeEach(async () => {
   await Promise.all([
      drawerDatabase.maps.clear(),
      drawerDatabase.mapRegions.clear(),
      drawerDatabase.mapPins.clear(),
   ]);
});

/** A host root with one region linked at a fresh standalone map. Returns the region id and the linked target. */
async function seedLinkedRegion() {
   const host = await createMap({ name: 'Host' });
   const target = await createMap({ name: 'Dungeon' });
   const { region } = await createRegionWithChild(host.id, SHAPE, xf(50, 50, 100, 100), 'Door');
   await linkMapToRegion(region.id, target.id);
   return { hostId: host.id, targetId: target.id, regionId: region.id };
}

describe('detection', () => {
   it('resolves a live link and reports it unbroken', async () => {
      const { targetId, regionId } = await seedLinkedRegion();
      const region = (await getRegion(regionId))!;

      expect((await resolveLinkTarget(region))?.id).toBe(targetId);
      expect(await isLinkBroken(region)).toBe(false);
   });

   it('detects a link whose target was deleted', async () => {
      const { targetId, regionId } = await seedLinkedRegion();
      await deleteMap(targetId);
      const region = (await getRegion(regionId))!;

      expect(await resolveLinkTarget(region)).toBeNull();
      expect(await isLinkBroken(region)).toBe(true);
      expect((await listBrokenLinkRegions()).map((r) => r.id)).toEqual([regionId]);
   });
});

describe('fixBrokenLink', () => {
   it('re-points the dangling link at another standalone map', async () => {
      const { targetId, regionId } = await seedLinkedRegion();
      await deleteMap(targetId);
      const replacement = await createMap({ name: 'New dungeon' });

      await fixBrokenLink(regionId, replacement.id);

      expect((await getRegion(regionId))?.target).toEqual({ kind: 'link', mapId: replacement.id });
      expect(await isLinkBroken((await getRegion(regionId))!)).toBe(false);
   });

   it('is cycle-checked', async () => {
      const { hostId, targetId, regionId } = await seedLinkedRegion();
      await deleteMap(targetId);
      // Re-pointing back at the region's own host tree would loop.
      await expect(fixBrokenLink(regionId, hostId)).rejects.toBeInstanceOf(MapLinkCycleError);
   });
});

describe('convertLinkToOwned', () => {
   it('mints a fresh empty owned child on the host and repoints the region to it', async () => {
      const { hostId, regionId } = await seedLinkedRegion();

      await convertLinkToOwned(regionId);

      const target = (await getRegion(regionId))?.target;
      expect(target?.kind).toBe('owned');
      const childId = target?.kind === 'owned' ? target.childMapId : '';
      const child = await getMap(childId);
      expect(child?.parentMapId).toBe(hostId);
      expect(await isMapSubtreeEmpty(childId)).toBe(true);
   });
});
