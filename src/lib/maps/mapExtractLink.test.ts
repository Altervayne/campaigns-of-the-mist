// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { createMap, getMap, setMapViewLocked, updateRootLegend } from './mapRepository';
import { createRegionWithChild, getRegion } from './mapRegionRepository';
import { createPoi } from './mapPinRepository';
import { deleteRegionAndChild, isMapSubtreeEmpty } from './mapCascade';
import { assignTag, createTag, listAssignmentsForEntities } from '@/lib/tags/tagRepository';
import { extractRegionSubmap, linkMapToRegion, willLinkReapOwnedContent } from './mapExtractLink';
import { MapLinkCycleError, MapLinkReapNotConfirmedError } from './mapErrors';

// -- Type Imports --
import type { QuickPinType, RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * Extract + link data ops against fake-indexeddb. Extract promotes an owned child to a standalone root (ids kept,
 * legend/view-lock inherited, drawer item minted) and links the region to it, reversibly. Link points a region at
 * a standalone map, reaping a now-orphaned owned child (empty silently, non-empty only with confirm), reversibly.
 */

const SHAPE: RegionShape = { kind: 'rect' };
const xf = (x: number, y: number, w: number, h: number): RegionTransform => ({ x, y, scaleX: w, scaleY: h, rotation: 0 });
const LEGEND: QuickPinType[] = [{ key: 'k1', shape: 'dot', color: '#ffffff', label: 'Cave' }];

beforeEach(async () => {
   await Promise.all([
      drawerDatabase.maps.clear(),
      drawerDatabase.mapRegions.clear(),
      drawerDatabase.mapPins.clear(),
      drawerDatabase.items.clear(),
      drawerDatabase.tags.clear(),
      drawerDatabase.tagAssignments.clear(),
   ]);
});

describe('extractRegionSubmap', () => {
   it('promotes the owned child to a standalone root, inheriting legend + view-lock, and links the region to it', async () => {
      const root = await createMap({ name: 'Kingdom' });
      await updateRootLegend(root.id, LEGEND);
      await setMapViewLocked(root.id, true);
      const { region, child } = await createRegionWithChild(root.id, SHAPE, xf(50, 50, 100, 100), 'Duchy');

      const { newRootId } = await extractRegionSubmap(region.id, null);

      expect(newRootId).toBe(child.id); // a move, not a copy: the id is unchanged
      const promoted = await getMap(child.id);
      expect(promoted?.parentMapId).toBeNull();
      expect(promoted?.legend).toEqual(LEGEND);
      expect(promoted?.viewLocked).toBe(true);
      expect((await getRegion(region.id))?.target).toEqual({ kind: 'link', mapId: child.id });
      expect((await getMapItemIdMap()).get(child.id)).toBeDefined(); // a MAP drawer item now resolves to it
   });

   it('is reversed by its undo: item gone, child re-parented, target owned again', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const { region, child } = await createRegionWithChild(root.id, SHAPE, xf(50, 50, 100, 100), 'Duchy');

      const { undo } = await extractRegionSubmap(region.id, null);
      await undo();

      const restored = await getMap(child.id);
      expect(restored?.parentMapId).toBe(root.id);
      expect(restored?.legend).toBeUndefined(); // root-only fields stripped back off the re-owned child
      expect((await getRegion(region.id))?.target).toEqual({ kind: 'owned', childMapId: child.id });
      expect((await getMapItemIdMap()).get(child.id)).toBeUndefined();
   });

   it('rejects a link region (nothing to extract)', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const standalone = await createMap({ name: 'Dungeon' });
      const { region } = await createRegionWithChild(root.id, SHAPE, xf(50, 50, 100, 100), 'Duchy');
      await linkMapToRegion(region.id, standalone.id);

      await expect(extractRegionSubmap(region.id, null)).rejects.toThrow();
   });
});

describe('linkMapToRegion over an empty owned child', () => {
   it('silently reaps the empty child and links the region', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const standalone = await createMap({ name: 'Dungeon' });
      const { region, child } = await createRegionWithChild(root.id, SHAPE, xf(50, 50, 100, 100), 'Duchy');

      const { reapedNonEmpty, undo } = await linkMapToRegion(region.id, standalone.id);

      expect(reapedNonEmpty).toBe(false);
      expect(await getMap(child.id)).toBeUndefined(); // the empty owned child is gone
      expect((await getRegion(region.id))?.target).toEqual({ kind: 'link', mapId: standalone.id });

      await undo();
      expect(await getMap(child.id)).toBeDefined();
      expect((await getRegion(region.id))?.target).toEqual({ kind: 'owned', childMapId: child.id });
   });
});

describe('linkMapToRegion over a non-empty owned child', () => {
   it('refuses without confirmReap and leaves everything intact', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const standalone = await createMap({ name: 'Dungeon' });
      const { region, child } = await createRegionWithChild(root.id, SHAPE, xf(50, 50, 100, 100), 'Duchy');
      await createPoi({ mapId: child.id, x: 1, y: 2, name: 'Vault' });

      await expect(linkMapToRegion(region.id, standalone.id)).rejects.toBeInstanceOf(MapLinkReapNotConfirmedError);
      expect(await getMap(child.id)).toBeDefined();
      expect((await getRegion(region.id))?.target).toEqual({ kind: 'owned', childMapId: child.id });
   });

   it('reaps with confirmReap and its undo restores the exact old subtree + tags + target', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const standalone = await createMap({ name: 'Dungeon' });
      const { region, child } = await createRegionWithChild(root.id, SHAPE, xf(50, 50, 100, 100), 'Duchy');
      const poi = await createPoi({ mapId: child.id, x: 1, y: 2, name: 'Vault' });
      const { child: grandchild } = await createRegionWithChild(child.id, SHAPE, xf(5, 5, 10, 10), 'Cellar');
      const tag = await createTag({ name: 'Faction', icon: 'tag' });
      await assignTag('mapLocation', poi.id, tag.id);

      const { reapedNonEmpty, undo } = await linkMapToRegion(region.id, standalone.id, { confirmReap: true });

      expect(reapedNonEmpty).toBe(true);
      expect(await getMap(child.id)).toBeUndefined();
      expect(await getMap(grandchild.id)).toBeUndefined();
      expect(await drawerDatabase.mapPins.get(poi.id)).toBeUndefined();
      expect((await getRegion(region.id))?.target).toEqual({ kind: 'link', mapId: standalone.id });

      await undo();
      expect(await getMap(child.id)).toBeDefined();
      expect(await getMap(grandchild.id)).toBeDefined();
      expect(await drawerDatabase.mapPins.get(poi.id)).toBeDefined();
      expect((await getRegion(region.id))?.target).toEqual({ kind: 'owned', childMapId: child.id });
      expect((await listAssignmentsForEntities('mapLocation', [poi.id])).length).toBe(1); // the tag join is back
   });
});

describe('linkMapToRegion guards', () => {
   it('rejects a target that is not a standalone root', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const { region, child } = await createRegionWithChild(root.id, SHAPE, xf(50, 50, 100, 100), 'Duchy');
      // `child` is owned (parentMapId set), so it is not a legal link target.
      await expect(linkMapToRegion(region.id, child.id)).rejects.toThrow();
   });

   it('rejects a link that would loop the graph and allows a legit sibling', async () => {
      const r1 = await createMap({ name: 'R1' });
      const r2 = await createMap({ name: 'R2' });
      const { region: rg1 } = await createRegionWithChild(r1.id, SHAPE, xf(50, 50, 100, 100), 'A');
      const { region: rg2 } = await createRegionWithChild(r2.id, SHAPE, xf(50, 50, 100, 100), 'B');

      // A legit sibling link is allowed.
      await linkMapToRegion(rg1.id, r2.id);
      // Now R2 is reachable from R1's tree; linking rg2 -> R1 would close the loop.
      await expect(linkMapToRegion(rg2.id, r1.id)).rejects.toBeInstanceOf(MapLinkCycleError);
   });
});

describe('many-to-one links', () => {
   it('lets two regions link the same map, and deleting one leaves the shared map + the other link intact', async () => {
      const r1 = await createMap({ name: 'R1' });
      const r2 = await createMap({ name: 'R2' });
      const shared = await createMap({ name: 'Shared dungeon' });
      const { region: rgA } = await createRegionWithChild(r1.id, SHAPE, xf(50, 50, 100, 100), 'A');
      const { region: rgB } = await createRegionWithChild(r2.id, SHAPE, xf(50, 50, 100, 100), 'B');

      await linkMapToRegion(rgA.id, shared.id);
      await linkMapToRegion(rgB.id, shared.id);
      expect((await getRegion(rgA.id))?.target).toEqual({ kind: 'link', mapId: shared.id });
      expect((await getRegion(rgB.id))?.target).toEqual({ kind: 'link', mapId: shared.id });

      // Deleting one link region reaps only its own row (the reaper follows owned edges only).
      await deleteRegionAndChild(rgA.id);
      expect(await getRegion(rgA.id)).toBeUndefined();
      expect(await getMap(shared.id)).toBeDefined();
      expect((await getRegion(rgB.id))?.target).toEqual({ kind: 'link', mapId: shared.id });
   });
});

describe('willLinkReapOwnedContent', () => {
   it('is true only for an owned region with a non-empty child', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const standalone = await createMap({ name: 'Dungeon' });
      const { region: empty } = await createRegionWithChild(root.id, SHAPE, xf(10, 10, 20, 20), 'Empty');
      const { region: full, child: fullChild } = await createRegionWithChild(root.id, SHAPE, xf(40, 40, 20, 20), 'Full');
      await createPoi({ mapId: fullChild.id, x: 1, y: 2, name: 'Vault' });

      expect(await willLinkReapOwnedContent(empty.id)).toBe(false);
      expect(await isMapSubtreeEmpty(fullChild.id)).toBe(false);
      expect(await willLinkReapOwnedContent(full.id)).toBe(true);

      await linkMapToRegion(empty.id, standalone.id);
      expect(await willLinkReapOwnedContent(empty.id)).toBe(false); // a link region reaps nothing
   });
});
