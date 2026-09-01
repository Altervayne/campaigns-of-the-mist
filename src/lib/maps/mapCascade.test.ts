// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createMap } from './mapRepository';
import { createRegionWithChild } from './mapRegionRepository';
import { createPoi } from './mapPinRepository';
import { collectSubtreeMapIds, deleteMapSubtree, deleteRegionAndChild } from './mapCascade';
import { collectReferencedMapHashes } from './collectReferencedMapHashes';
import { assignTag, createTag } from '@/lib/tags/tagRepository';

/*
 * Subtree cascade against fake-indexeddb. A region's child is a normal `maps` row, so the reference-counted
 * GC reclaims its image the moment the row is deleted - these tests prove the whole subtree (nodes +
 * regions + pins + the pins' tag assignments) is removed and its hashes fall out of the referenced set.
 */

beforeEach(async () => {
   await Promise.all([
      drawerDatabase.maps.clear(),
      drawerDatabase.mapRegions.clear(),
      drawerDatabase.mapPins.clear(),
      drawerDatabase.tags.clear(),
      drawerDatabase.tagAssignments.clear(),
   ]);
});

/** A rect shape + a plain translate/scale transform, for seeding regions in these structural tests. */
const RECT = { kind: 'rect' } as const;
const xf = (x: number, y: number, w: number, h: number) => ({ x, y, scaleX: w, scaleY: h, rotation: 0 });

/** Builds root -> child -> grandchild, each region-linked, with each node carrying a distinct image hash. */
async function seedTree() {
   const root = await createMap({ name: 'Kingdom' });
   const { child } = await createRegionWithChild(root.id, RECT, xf(50, 50, 100, 100), 'Duchy');
   const { child: grandchild, region: deepRegion } = await createRegionWithChild(child.id, RECT, xf(35, 35, 50, 50), 'Town');
   await drawerDatabase.maps.update(root.id, { imageAssetHash: 'h-root' });
   await drawerDatabase.maps.update(child.id, { imageAssetHash: 'h-child' });
   await drawerDatabase.maps.update(grandchild.id, { imageAssetHash: 'h-grand' });
   return { rootId: root.id, childId: child.id, grandchildId: grandchild.id, deepRegionId: deepRegion.id };
}

describe('collectSubtreeMapIds', () => {
   it('gathers the root and every descendant', async () => {
      const { rootId, childId, grandchildId } = await seedTree();
      const ids = await collectSubtreeMapIds(rootId);
      expect(new Set(ids)).toEqual(new Set([rootId, childId, grandchildId]));
   });
});

describe('deleteMapSubtree', () => {
   it('removes every node and region in the subtree and drops their hashes from the referenced set', async () => {
      const { rootId } = await seedTree();
      expect(await drawerDatabase.maps.count()).toBe(3);
      expect(await drawerDatabase.mapRegions.count()).toBe(2);
      expect(await collectReferencedMapHashes()).toEqual(new Set(['h-root', 'h-child', 'h-grand']));

      await deleteMapSubtree(rootId);

      expect(await drawerDatabase.maps.count()).toBe(0);
      expect(await drawerDatabase.mapRegions.count()).toBe(0);
      expect(await collectReferencedMapHashes()).toEqual(new Set());
   });

   it('reaps pins AND regions on subtree nodes plus their tag assignments', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const { region, child } = await createRegionWithChild(root.id, RECT, xf(50, 50, 100, 100), 'Duchy');
      // A POI on the root and one on the child, plus the region itself - each tagged (mapLocation join).
      const rootPoi = await createPoi({ mapId: root.id, x: 10, y: 10, name: 'Gate' });
      const childPoi = await createPoi({ mapId: child.id, x: 20, y: 20, name: 'Vault' });
      const tag = await createTag({ name: 'Faction', icon: 'tag' });
      await assignTag('mapLocation', rootPoi.id, tag.id);
      await assignTag('mapLocation', childPoi.id, tag.id);
      await assignTag('mapLocation', region.id, tag.id); // a REGION is a place too
      expect(await drawerDatabase.mapPins.count()).toBe(2);
      expect(await drawerDatabase.tagAssignments.count()).toBe(3);

      await deleteMapSubtree(root.id);

      expect(await drawerDatabase.mapPins.count()).toBe(0);
      expect(await drawerDatabase.mapRegions.count()).toBe(0);
      expect(await drawerDatabase.tagAssignments.count()).toBe(0); // no dangling mapLocation links (pins OR regions)
      expect(await drawerDatabase.tags.count()).toBe(1); // the tag DEFINITION survives (it's library-global)
   });
});

describe('deleteRegionAndChild', () => {
   it('deletes only the child subtree and its region (+ the region\'s tag assignments), leaving the ancestor intact', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const { region, child } = await createRegionWithChild(root.id, RECT, xf(50, 50, 100, 100), 'Duchy');
      await createRegionWithChild(child.id, RECT, xf(5, 5, 10, 10), 'Deep');
      await drawerDatabase.maps.update(root.id, { imageAssetHash: 'h-root' });
      const tag = await createTag({ name: 'Faction', icon: 'tag' });
      await assignTag('mapLocation', region.id, tag.id); // the deleted region carries a tag
      expect(await drawerDatabase.tagAssignments.count()).toBe(1);

      await deleteRegionAndChild(region.id);

      // Root survives; the child, its grandchild, both regions, and the region's tag assignment are gone.
      expect(await drawerDatabase.maps.count()).toBe(1);
      expect((await drawerDatabase.maps.toArray())[0].id).toBe(root.id);
      expect(await drawerDatabase.mapRegions.count()).toBe(0);
      expect(await drawerDatabase.tagAssignments.count()).toBe(0); // region's mapLocation link reaped
      expect(await drawerDatabase.tags.count()).toBe(1); // definition survives
   });
});
