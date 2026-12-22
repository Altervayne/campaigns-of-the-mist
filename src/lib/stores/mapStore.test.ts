// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { useMapStore } from './mapStore';
import { rememberBaseBlob, rememberBaseBitmap, releaseBaseTextureCache } from '@/lib/maps/mapBaseTextureCache';
import { useTagsStore } from './tagsStore';
import { createMap, getMap } from '@/lib/maps/mapRepository';
import { createQuickPin } from '@/lib/maps/mapPinRepository';
import { createRegionWithChild, getRegionByChild } from '@/lib/maps/mapRegionRepository';
import { willLinkReapOwnedContent } from '@/lib/maps/mapExtractLink';
import { regionShapeFromBounds, DEFAULT_REGULAR_SIDES } from '@/lib/maps/regionAuthoring';
import { mintMapDrawerItem } from '@/lib/maps/mapDrawerItem';
import { getItem, getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { displayedRootId } from '@/lib/maps/mapNavigation';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';
import type { MapRegion } from '@/lib/types/map';
import type { Viewport } from '@/lib/types/board';

/** A minimal live-tag stand-in for driving the store's tags-revision prune subscription. */
const liveTag = (id: string): TagRecord => ({ id } as TagRecord);

/*
 * The map store's quick-pin legend surface against fake-indexeddb: a legend TYPE lives tree-wide on the root
 * node, arming/creating/patching/deleting it flows through the store, and the dim-not-hide filter is store
 * state (a fade), never a stamp delete. Stamps carry only a `legendKey`, so a delete must reap them tree-wide.
 */

/**
 * Lets the store's async loads (point -> loadNode/loadLegend) and fire-and-forget persists settle. Each round
 * queues a transaction over every table, which runs only after the work already queued; the rounds cover an
 * action that chains several reads and writes.
 */
async function settle(): Promise<void> {
   for (let round = 0; round < 5; round += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await drawerDatabase.transaction('rw', drawerDatabase.tables, () => drawerDatabase.maps.count());
   }
}

beforeEach(async () => {
   await Promise.all([drawerDatabase.maps.clear(), drawerDatabase.mapPins.clear()]);
});

afterEach(() => {
   useMapStore.getState().actions.point(null);
});

describe('mapStore quick-pin legend', () => {
   it('creates a legend type, arms it, and persists it onto the root node', async () => {
      const root = await createMap();
      useMapStore.getState().actions.point(root.id);
      await settle();

      const key = await useMapStore.getState().actions.createQuickPinType({ shape: 'dot', color: '#ef4444', label: 'Trap' });
      await settle();

      const state = useMapStore.getState();
      expect(state.legend).toHaveLength(1);
      expect(state.legend[0].key).toBe(key);
      expect(state.armedLegendKey).toBe(key); // armed for immediate stamping
      expect((await getMap(root.id))?.legend?.[0].label).toBe('Trap'); // persisted tree-wide
   });

   it('patches a legend type in place (re-skins its stamps)', async () => {
      const root = await createMap();
      useMapStore.getState().actions.point(root.id);
      await settle();
      const key = await useMapStore.getState().actions.createQuickPinType({ shape: 'dot', color: '#ef4444', label: 'Trap' });

      await useMapStore.getState().actions.updateQuickPinType(key, { color: '#3b82f6', shape: 'ring' });
      await settle();

      const type = useMapStore.getState().legend.find((entry) => entry.key === key);
      expect(type?.color).toBe('#3b82f6');
      expect(type?.shape).toBe('ring');
      expect((await getMap(root.id))?.legend?.[0].color).toBe('#3b82f6');
   });

   it('deletes a type and reaps every stamp of it across the tree, clearing armed + dim', async () => {
      const root = await createMap();
      const child = await createMap({ parentMapId: root.id });
      useMapStore.getState().actions.point(root.id);
      await settle();
      const key = await useMapStore.getState().actions.createQuickPinType({ shape: 'dot', color: '#ef4444', label: 'Trap' });

      // A stamp on the displayed root (via the store) and one on the child node (direct), plus a survivor type.
      await useMapStore.getState().actions.stampQuickPin(100, 100);
      await createQuickPin({ mapId: child.id, legendKey: key, x: 5, y: 5 });
      useMapStore.getState().actions.toggleLegendDim(key);
      await settle();
      expect(await drawerDatabase.mapPins.count()).toBe(2);

      await useMapStore.getState().actions.deleteQuickPinType(key);
      await settle();

      const state = useMapStore.getState();
      expect(state.legend).toHaveLength(0);
      expect(state.armedLegendKey).toBeNull();
      expect(state.dimmedLegendKeys).not.toContain(key);
      expect(state.pins.some((pin) => pin.kind === 'quick' && pin.legendKey === key)).toBe(false);
      expect(await drawerDatabase.mapPins.count()).toBe(0); // stamps reaped tree-wide (root + child)
   });

   it('dims a type without hiding its stamps (dim-not-hide is a filter, not a delete)', async () => {
      const root = await createMap();
      useMapStore.getState().actions.point(root.id);
      await settle();
      const key = await useMapStore.getState().actions.createQuickPinType({ shape: 'dot', color: '#ef4444', label: 'Trap' });
      await useMapStore.getState().actions.stampQuickPin(10, 10);
      await settle();

      useMapStore.getState().actions.toggleLegendDim(key);
      expect(useMapStore.getState().dimmedLegendKeys).toContain(key);
      expect(await drawerDatabase.mapPins.count()).toBe(1); // stamp still present, just faded

      useMapStore.getState().actions.clearLegendDim();
      expect(useMapStore.getState().dimmedLegendKeys).toHaveLength(0);
   });
});

describe('mapStore legend tag filter', () => {
   afterEach(() => {
      useMapStore.getState().actions.clearHiddenTags();
      useTagsStore.setState({ tags: [] });
   });

   it('defaults to Dim visibility and toggles a tag hidden then visible', () => {
      expect(useMapStore.getState().legendVisibilityMode).toBe('dim');

      useMapStore.getState().actions.toggleTagHidden('a');
      expect(useMapStore.getState().hiddenTagIds).toEqual(['a']);
      useMapStore.getState().actions.toggleTagHidden('a');
      expect(useMapStore.getState().hiddenTagIds).toEqual([]);
   });

   it('sets the visibility mode for the whole legend', () => {
      useMapStore.getState().actions.setLegendVisibilityMode('hide');
      expect(useMapStore.getState().legendVisibilityMode).toBe('hide');
      useMapStore.getState().actions.setLegendVisibilityMode('dim');
      expect(useMapStore.getState().legendVisibilityMode).toBe('dim');
   });

   it('solos a tag by hiding every other in-use tag, and restores on re-solo', () => {
      const inUse = ['a', 'b', 'c'];
      useMapStore.getState().actions.soloTag('a', inUse);
      expect(useMapStore.getState().hiddenTagIds.sort()).toEqual(['b', 'c']);

      // Re-soloing the spotlit tag restores all visible.
      useMapStore.getState().actions.soloTag('a', inUse);
      expect(useMapStore.getState().hiddenTagIds).toEqual([]);
   });

   it('clearHiddenTags shows every place again', () => {
      useMapStore.getState().actions.toggleTagHidden('a');
      useMapStore.getState().actions.toggleTagHidden('b');
      useMapStore.getState().actions.clearHiddenTags();
      expect(useMapStore.getState().hiddenTagIds).toEqual([]);
   });

   it('prunes a deleted tag out of the hidden set when the library changes', () => {
      useMapStore.getState().actions.toggleTagHidden('a');
      useMapStore.getState().actions.toggleTagHidden('gone');

      // The library loses 'gone'; the tags-revision subscription drops it from the hidden set.
      useTagsStore.setState({ tags: [liveTag('a')] });
      expect(useMapStore.getState().hiddenTagIds).toEqual(['a']);
   });

   it('resets the hidden set and visibility mode on a tab-root change', async () => {
      const root = await createMap();
      useMapStore.getState().actions.point(root.id);
      await settle();
      useMapStore.getState().actions.toggleTagHidden('a');
      useMapStore.getState().actions.setLegendVisibilityMode('hide');

      useMapStore.getState().actions.point(null); // close the tab
      const state = useMapStore.getState();
      expect(state.hiddenTagIds).toEqual([]);
      expect(state.legendVisibilityMode).toBe('dim');
   });
});

describe('mapStore view/edit mode', () => {
   it('defaults to Edit (viewLocked absent) when a tab opens', async () => {
      const root = await createMap();
      expect((await getMap(root.id))?.viewLocked).toBeUndefined(); // no migration; absent means Edit

      useMapStore.getState().actions.point(root.id);
      await settle();
      expect(useMapStore.getState().viewLocked).toBe(false);
   });

   it('locks to View, persisting on the root and forcing the select tool', async () => {
      const root = await createMap();
      useMapStore.getState().actions.point(root.id);
      await settle();
      // Arm an authoring tool + an authoring-only ephemeral, then lock.
      useMapStore.getState().actions.setTool('region');
      useMapStore.setState({ activeVertex: { pathId: 'p', index: 0 }, selectedAssemblyIds: ['a'] });

      await useMapStore.getState().actions.setMapMode('view');
      await settle();

      const state = useMapStore.getState();
      expect(state.viewLocked).toBe(true);
      expect(state.tool).toBe('select'); // View forces select
      expect(state.activeVertex).toBeNull();
      expect(state.selectedAssemblyIds).toHaveLength(0);
      expect((await getMap(root.id))?.viewLocked).toBe(true); // persisted tree-wide
   });

   it('toggles back to Edit, persisting the cleared flag', async () => {
      const root = await createMap();
      useMapStore.getState().actions.point(root.id);
      await settle();

      await useMapStore.getState().actions.setMapMode('view');
      await settle();
      useMapStore.getState().actions.toggleMapMode(); // -> edit

      // The toggle does not return its write, so wait for the state it sets afterwards.
      await vi.waitFor(() => expect(useMapStore.getState().viewLocked).toBe(false));
      expect((await getMap(root.id))?.viewLocked).toBe(false);
   });

   it('loads a stored View lock tree-wide when a tab opens', async () => {
      const root = await createMap();
      useMapStore.getState().actions.point(root.id);
      await settle();
      await useMapStore.getState().actions.setMapMode('view');
      await settle();

      // Re-point (a tab switch away and back) reloads the persisted mode from the root.
      useMapStore.getState().actions.point(null);
      useMapStore.getState().actions.point(root.id);
      await settle();
      expect(useMapStore.getState().viewLocked).toBe(true);
   });
});

/*
 * The lineage-aware navigation plumbing: the trail carries each hop's lineage root, tree-wide reads follow the
 * DISPLAYED root (not the tab root), and crossing into another lineage reloads that root's legend + view lock
 * synchronously from a per-root cache. On owned-only trees the displayed root always equals the tab root.
 */
describe('mapStore lineage navigation', () => {
   /** Adds an owned region (+ its child node) to `parentMapId`, so a descent has somewhere to go. */
   async function addRegion(parentMapId: string, label = ''): Promise<MapRegion> {
      const { shape, transform } = regionShapeFromBounds('rect', { x: 0, y: 0, width: 100, height: 100 }, DEFAULT_REGULAR_SIDES);
      const { region } = await createRegionWithChild(parentMapId, shape, transform, label);
      return region;
   }

   /** The child node id an owned region opens (every region created here is owned). */
   function ownedChildId(region: MapRegion): string {
      if (region.target.kind !== 'owned') throw new Error('expected an owned region');
      return region.target.childMapId;
   }

   /** Forges a link-style hop onto the trail (a linked map as its own lineage root), for the pre-Data-union plumbing. */
   function forgeCrossing(rootId: string, name: string): void {
      useMapStore.setState((state) => ({ nav: { trail: [...state.nav.trail, { id: rootId, name, lineageRootId: rootId }], currentNodeId: state.nav.currentNodeId } }));
   }

   it('an owned descent keeps the displayed root on the tab root', async () => {
      const root = await createMap();
      const region = await addRegion(root.id);
      useMapStore.getState().actions.point(root.id);
      await settle();

      useMapStore.getState().actions.enterRegion(region);
      await settle();

      const state = useMapStore.getState();
      expect(state.nav.currentNodeId).toBe(ownedChildId(region));
      expect(state.activeMapId).toBe(root.id);
      expect(displayedRootId(state.nav)).toBe(root.id); // same lineage, deeper
   });

   it('reloads a crossed lineage legend + view lock, and restores them from cache on return', async () => {
      const rootA = await createMap();
      const rootB = await createMap();

      // Give B its own persisted legend + View lock, then leave the tab.
      useMapStore.getState().actions.point(rootB.id);
      await settle();
      await useMapStore.getState().actions.createQuickPinType({ shape: 'dot', color: '#ef4444', label: 'Trap' });
      await useMapStore.getState().actions.setMapMode('view');
      await settle();
      useMapStore.getState().actions.point(null);

      // Open A (empty legend, Edit), then cross into B: B's settings load (cache miss).
      useMapStore.getState().actions.point(rootA.id);
      await settle();
      forgeCrossing(rootB.id, 'Linked ruins');
      useMapStore.getState().actions.goToTrailNode(1);
      await settle();

      let state = useMapStore.getState();
      expect(displayedRootId(state.nav)).toBe(rootB.id);
      expect(state.activeMapId).toBe(rootA.id); // tab root unchanged by the crossing
      expect(state.viewLocked).toBe(true);
      expect(state.legend).toHaveLength(1);

      // Ascend back to A: its settings restore (cache hit).
      useMapStore.getState().actions.goToTrailNode(0);
      await settle();
      state = useMapStore.getState();
      expect(displayedRootId(state.nav)).toBe(rootA.id);
      expect(state.viewLocked).toBe(false);
      expect(state.legend).toHaveLength(0);
   });

   it('syncs a region label when renaming a descended child (child branch)', async () => {
      const root = await createMap();
      const region = await addRegion(root.id, 'Old Area');
      useMapStore.getState().actions.point(root.id);
      await settle();
      useMapStore.getState().actions.enterRegion(region);
      await settle();

      await useMapStore.getState().actions.rename('New Area');
      await settle();

      expect((await getRegionByChild(ownedChildId(region)))?.label).toBe('New Area');
   });

   it('syncs a displayed root drawer item on rename even when it is not the tab root', async () => {
      await drawerDatabase.items.clear();
      const rootA = await createMap();
      const rootB = await createMap();
      await mintMapDrawerItem({ rootMapId: rootB.id, name: rootB.name, parentFolderId: null });

      // Cross from A's tab into B (a root that is NOT this tab's root), then rename it.
      useMapStore.getState().actions.point(rootA.id);
      await settle();
      forgeCrossing(rootB.id, 'Linked ruins');
      useMapStore.getState().actions.goToTrailNode(1);
      await settle();
      expect(useMapStore.getState().activeMapId).toBe(rootA.id); // gate keys off parentMapId, not this

      await useMapStore.getState().actions.rename('Haunted Keep');
      await settle();

      const itemId = (await getMapItemIdMap()).get(rootB.id);
      expect(itemId).toBeDefined();
      expect((await getItem(itemId!))?.name).toBe('Haunted Keep');
   });
});

/*
 * The store wiring for region Extract/Link (Slice 3b): loading a node resolves each region's link state into the
 * two id sets that drive the affordance + menu (extractable owned regions, broken links), and the extract/link/
 * convert actions run the ops and re-sync the displayed node so those sets and the region's target update.
 */
describe('mapStore region extract/link', () => {
   beforeEach(async () => {
      await Promise.all([drawerDatabase.mapRegions.clear(), drawerDatabase.folders.clear(), drawerDatabase.items.clear()]);
   });

   const RECT = regionShapeFromBounds('rect', { x: 0, y: 0, width: 100, height: 100 }, DEFAULT_REGULAR_SIDES);

   /** Waits for `predicate` to hold: the link-state refresh runs after a node loads, over several DB reads. */
   async function waitFor(predicate: () => boolean): Promise<void> {
      for (let attempt = 0; attempt < 40 && !predicate(); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 0));
   }

   /** An owned region on `parentMapId`; when `withContent`, its child gets a sub-region so it is non-empty. */
   async function addOwned(parentMapId: string, label: string, withContent: boolean): Promise<MapRegion> {
      const { region, child } = await createRegionWithChild(parentMapId, RECT.shape, RECT.transform, label);
      if (withContent) await createRegionWithChild(child.id, RECT.shape, RECT.transform, 'inner');
      return region;
   }

   it('marks only an owned region with content as extractable', async () => {
      const root = await createMap();
      const full = await addOwned(root.id, 'Keep', true);
      const empty = await addOwned(root.id, 'Blank', false);
      useMapStore.getState().actions.point(root.id);
      await settle();
      await waitFor(() => useMapStore.getState().extractableRegionIds.length > 0);

      const state = useMapStore.getState();
      expect(state.extractableRegionIds).toContain(full.id);
      expect(state.extractableRegionIds).not.toContain(empty.id);
      expect(state.brokenLinkRegionIds).toHaveLength(0);
   });

   it('extracts an owned region to a standalone root and flips it to a link', async () => {
      const root = await createMap();
      const region = await addOwned(root.id, 'Sunless Citadel', true);
      const childId = region.target.kind === 'owned' ? region.target.childMapId : '';
      expect((await getMap(childId))?.name).toBe('New area'); // the child starts on the default name
      useMapStore.getState().actions.point(root.id);
      await settle();

      // A dialog name distinct from the child's default, so the rename actually fires.
      const result = await useMapStore.getState().actions.extractRegion(region.id, 'Sunless Citadel', null);
      await settle();

      expect(result?.newRootId).toBe(childId); // a move, not a copy: the child id is kept
      expect((await getMap(childId))?.parentMapId).toBeNull(); // now a standalone root
      expect((await getMap(childId))?.name).toBe('Sunless Citadel'); // the typed name renames the new root
      const itemId = (await getMapItemIdMap()).get(childId);
      expect(itemId).toBeDefined(); // minted its own drawer item
      expect((await getItem(itemId!))?.name).toBe('Sunless Citadel'); // the drawer item carries the typed name
      const stored = useMapStore.getState().regions.find((entry) => entry.id === region.id);
      expect(stored?.target.kind).toBe('link'); // the region now links out
      expect(useMapStore.getState().extractableRegionIds).not.toContain(region.id); // a link is not extractable
   });

   it('undoes an extract back to an owned region, restoring the original child name', async () => {
      const root = await createMap();
      const region = await addOwned(root.id, 'Cave', true);
      const childId = region.target.kind === 'owned' ? region.target.childMapId : '';
      useMapStore.getState().actions.point(root.id);
      await settle();

      // Rename in the dialog, so undo has both the promotion AND the rename to reverse.
      const result = await useMapStore.getState().actions.extractRegion(region.id, 'Cavern of Echoes', null);
      await settle();
      expect((await getMap(childId))?.name).toBe('Cavern of Echoes');
      await result!.undo();
      await settle();

      expect((await getMap(childId))?.parentMapId).toBe(root.id); // re-parented back under the host
      expect((await getMap(childId))?.name).toBe('New area'); // and back to its original name
      expect((await getMapItemIdMap()).get(childId)).toBeUndefined(); // the minted item is gone
      expect(useMapStore.getState().regions.find((entry) => entry.id === region.id)?.target.kind).toBe('owned');
   });

   it('links over an empty owned child silently, and detects a broken link when the target is deleted', async () => {
      const root = await createMap();
      const target = await createMap({ name: 'Shared dungeon' });
      await mintMapDrawerItem({ rootMapId: target.id, name: target.name, parentFolderId: null });
      const region = await addOwned(root.id, 'Door', false);
      useMapStore.getState().actions.point(root.id);
      await settle();

      const result = await useMapStore.getState().actions.linkRegion(region.id, target.id, false);
      await settle();
      expect(result?.reapedNonEmpty).toBe(false);
      expect(useMapStore.getState().regions.find((entry) => entry.id === region.id)?.target.kind).toBe('link');
      expect(useMapStore.getState().brokenLinkRegionIds).not.toContain(region.id); // target still lives

      // Delete the linked map's row, then reload: the region's link now dangles.
      await drawerDatabase.maps.delete(target.id);
      useMapStore.getState().actions.point(null);
      useMapStore.getState().actions.point(root.id);
      await settle();
      await waitFor(() => useMapStore.getState().brokenLinkRegionIds.includes(region.id));
      expect(useMapStore.getState().brokenLinkRegionIds).toContain(region.id);
   });

   it('gates a re-link over a non-empty owned child on confirmReap, then restores it on undo', async () => {
      const root = await createMap();
      const target = await createMap({ name: 'Elsewhere' });
      const region = await addOwned(root.id, 'Vault', true);
      const childId = region.target.kind === 'owned' ? region.target.childMapId : '';
      useMapStore.getState().actions.point(root.id);
      await settle();

      expect(await willLinkReapOwnedContent(region.id)).toBe(true); // drives the destructive confirm
      await expect(useMapStore.getState().actions.linkRegion(region.id, target.id, false)).rejects.toBeTruthy();

      const result = await useMapStore.getState().actions.linkRegion(region.id, target.id, true);
      await settle();
      expect(result?.reapedNonEmpty).toBe(true);
      expect(await getMap(childId)).toBeUndefined(); // the old owned subtree was reaped

      await result!.undo();
      await settle();
      expect((await getMap(childId))?.parentMapId).toBe(root.id); // the reaped subtree came back
      expect(useMapStore.getState().regions.find((entry) => entry.id === region.id)?.target.kind).toBe('owned');
   });

   it('converts a link region back to a fresh empty owned area', async () => {
      const root = await createMap();
      const target = await createMap({ name: 'Ruins' });
      const region = await addOwned(root.id, 'Gate', false);
      useMapStore.getState().actions.point(root.id);
      await settle();
      await useMapStore.getState().actions.linkRegion(region.id, target.id, false);
      await settle();

      await useMapStore.getState().actions.convertRegionLink(region.id);
      await settle();

      const stored = useMapStore.getState().regions.find((entry) => entry.id === region.id);
      expect(stored?.target.kind).toBe('owned'); // detached back to a normal owned area
      const childId = stored?.target.kind === 'owned' ? stored.target.childMapId : '';
      expect((await getMap(childId))?.parentMapId).toBe(root.id); // a fresh child under the host
   });
});

/*
 * Per-tab descent memory: a map tab's cross-lineage nav trail is captured on switch-away and restored on return,
 * so a tab keeps its deep node instead of snapping back to the root. A hop whose node vanished while parked is
 * dropped, truncating to the nearest surviving ancestor rather than blank-surfacing. Tab close evicts the memory.
 */
describe('mapStore per-tab nav trail memory', () => {
   beforeEach(async () => {
      await drawerDatabase.mapRegions.clear();
   });

   const RECT = regionShapeFromBounds('rect', { x: 0, y: 0, width: 100, height: 100 }, DEFAULT_REGULAR_SIDES);

   function ownedChild(region: MapRegion): string {
      if (region.target.kind !== 'owned') throw new Error('expected an owned region');
      return region.target.childMapId;
   }

   /** Builds root -> A -> B (owned) and descends the resident tab two levels into B. */
   async function descendTwoLevels(): Promise<{ root: string; childA: string; childB: string }> {
      const root = await createMap();
      const { region: regionA } = await createRegionWithChild(root.id, RECT.shape, RECT.transform, 'Area A');
      const childA = ownedChild(regionA);
      const { region: regionB } = await createRegionWithChild(childA, RECT.shape, RECT.transform, 'Area B');
      const childB = ownedChild(regionB);
      useMapStore.getState().actions.point(root.id);
      await settle();
      useMapStore.getState().actions.enterRegion(regionA);
      await settle();
      useMapStore.getState().actions.enterRegion(regionB);
      await settle();
      expect(useMapStore.getState().nav.currentNodeId).toBe(childB);
      expect(useMapStore.getState().nav.trail).toHaveLength(3);
      return { root: root.id, childA, childB };
   }

   it('restores the descended trail on switch-away and back', async () => {
      const { root, childB } = await descendTwoLevels();

      useMapStore.getState().actions.point(null); // switch to another tab
      await settle();
      expect(useMapStore.getState().activeMapId).toBeNull();

      useMapStore.getState().actions.point(root); // switch back
      await settle();

      const state = useMapStore.getState();
      expect(state.activeMapId).toBe(root);
      expect(state.nav.currentNodeId).toBe(childB); // landed on the deep node, not the root
      expect(state.nav.trail).toHaveLength(3);
   });

   it('truncates to the nearest surviving ancestor when the deep node was deleted while away', async () => {
      const { root, childA, childB } = await descendTwoLevels();

      useMapStore.getState().actions.point(null);
      await settle();
      await drawerDatabase.maps.delete(childB); // the deep node vanishes while parked

      useMapStore.getState().actions.point(root);
      await settle();

      const state = useMapStore.getState();
      expect(state.nav.currentNodeId).toBe(childA); // dropped from the missing hop to its surviving parent
      expect(state.nav.trail).toHaveLength(2);
   });

   it('truncates a missing middle hop back to the root', async () => {
      const { root, childA } = await descendTwoLevels();

      useMapStore.getState().actions.point(null);
      await settle();
      await drawerDatabase.maps.delete(childA); // a middle hop vanishes, so its child is unreachable too

      useMapStore.getState().actions.point(root);
      await settle();

      const state = useMapStore.getState();
      expect(state.nav.currentNodeId).toBe(root);
      expect(state.nav.trail).toHaveLength(1);
   });

   it('forgetMapNav evicts the captured trail so a reopened tab starts at the root', async () => {
      const { root, childB } = await descendTwoLevels();
      expect(childB).not.toBe(root); // sanity: the deep node really differs from the root

      useMapStore.getState().actions.point(null);
      await settle();
      useMapStore.getState().actions.forgetMapNav(root); // the close path evicts

      useMapStore.getState().actions.point(root);
      await settle();

      const state = useMapStore.getState();
      expect(state.nav.currentNodeId).toBe(root); // no stale trail resurrected
      expect(state.nav.trail).toHaveLength(1);
   });

   it('a to-root reload evicts the captured trail (a later return stays at root)', async () => {
      const { root } = await descendTwoLevels();

      useMapStore.getState().actions.reloadActiveMap();
      await settle();
      expect(useMapStore.getState().nav.currentNodeId).toBe(root);

      // Switch away (now at root, so nothing new is captured) and back: nothing to restore.
      useMapStore.getState().actions.point(null);
      await settle();
      useMapStore.getState().actions.point(root);
      await settle();
      expect(useMapStore.getState().nav.currentNodeId).toBe(root);
   });
});

/*
 * The level cross-fade capture: a descent/ascent freezes the outgoing level (`previousLevel`) so the surface
 * dissolves instead of blanking. Capture reads the decoded base blob on hand and mints a synchronous object-URL;
 * it is skipped under reduced motion and on a jump/reveal. endTransition revokes the frozen url.
 */
describe('mapStore level cross-fade capture', () => {
   const RECT = regionShapeFromBounds('rect', { x: 0, y: 0, width: 100, height: 100 }, DEFAULT_REGULAR_SIDES);
   const HASH = 'texture-hash';
   const OUT_VIEWPORT: Viewport = { x: 5, y: 6, zoom: 2 };
   let created: string[] = [];
   let revoked: string[] = [];

   /** A fake decoded bitmap (jsdom has no createImageBitmap); `close` is countable. */
   const fakeBitmap = (width = 200, height = 100): ImageBitmap => ({ width, height, close: vi.fn() } as unknown as ImageBitmap);

   beforeEach(async () => {
      await drawerDatabase.mapRegions.clear();
      releaseBaseTextureCache(); // drop any bitmap a prior test left, so capture reads a known cache
      // Node has no blob-URL methods; stub them so capture can mint/revoke countable ids.
      created = [];
      revoked = [];
      let next = 0;
      URL.createObjectURL = vi.fn(() => { const url = `blob:mock-${++next}`; created.push(url); return url; }) as unknown as typeof URL.createObjectURL;
      URL.revokeObjectURL = vi.fn((url: string) => { revoked.push(url); }) as unknown as typeof URL.revokeObjectURL;
   });

   afterEach(() => {
      delete (globalThis as unknown as { window?: unknown }).window; // drop any forced reduced-motion stub
   });

   /** Builds root + an owned region, descends nothing, and injects a decoded base texture onto the resident node. */
   async function armedRoot(): Promise<{ root: string; region: MapRegion }> {
      const root = await createMap();
      const { region } = await createRegionWithChild(root.id, RECT.shape, RECT.transform, 'Area');
      useMapStore.getState().actions.point(root.id);
      await settle();
      useMapStore.setState((state) => ({ map: { ...state.map!, imageAssetHash: HASH, dims: { width: 200, height: 100 }, viewport: OUT_VIEWPORT } }));
      rememberBaseBlob(HASH, false, new Blob(['x']));
      return { root: root.id, region };
   }

   it('captures the outgoing level on enterRegion under motion', async () => {
      const { region } = await armedRoot();

      useMapStore.getState().actions.enterRegion(region);

      const state = useMapStore.getState();
      expect(state.previousLevel).not.toBeNull();
      expect(state.previousLevel!.kind).toBe('enter');
      expect(state.previousLevel!.dims).toEqual({ width: 200, height: 100 });
      expect(state.previousLevel!.viewport).toEqual(OUT_VIEWPORT);
      expect(state.previousLevel!.url).toBe(created[0]);
      expect(state.textureReady).toBe(false); // reset so the cover holds until the incoming decodes
      expect(state.previousLevel!.bitmap).toBeNull(); // only the blob was cached; cover falls back to the <img>
      await settle();
   });

   it('captures the decoded bitmap when it is on hand', async () => {
      const { region } = await armedRoot();
      const bitmap = fakeBitmap();
      rememberBaseBitmap(HASH, false, bitmap); // decoded pixels now cached alongside the blob

      useMapStore.getState().actions.enterRegion(region);

      expect(useMapStore.getState().previousLevel!.bitmap).toBe(bitmap); // cover paints these in-frame
      await settle();
   });

   it('freezes the outgoing regions + pins on enterRegion', async () => {
      const root = await createMap();
      const { region } = await createRegionWithChild(root.id, RECT.shape, RECT.transform, 'Area');
      await createQuickPin({ mapId: root.id, legendKey: 'trap', x: 2, y: 3 });
      useMapStore.getState().actions.point(root.id);
      await settle();
      useMapStore.setState((state) => ({ map: { ...state.map!, imageAssetHash: HASH, dims: { width: 200, height: 100 }, viewport: OUT_VIEWPORT } }));
      rememberBaseBlob(HASH, false, new Blob(['x']));

      useMapStore.getState().actions.enterRegion(region);

      const prev = useMapStore.getState().previousLevel!;
      expect(prev.regions).toHaveLength(1);
      expect(prev.regions[0].id).toBe(region.id);
      expect(prev.pins).toHaveLength(1);
      expect(typeof prev.chromeScale).toBe('number');
      await settle();
   });

   it('freezes the outgoing regions + pins on an ascend (goToTrailNode)', async () => {
      const { region } = await armedRoot();
      const childId = region.target.kind === 'owned' ? region.target.childMapId : '';
      // Seed the child with its own markup, then descend into it so the store holds it.
      await createRegionWithChild(childId, RECT.shape, RECT.transform, 'Sub');
      await createQuickPin({ mapId: childId, legendKey: 'trap', x: 1, y: 1 });
      useMapStore.getState().actions.enterRegion(region);
      await settle();
      expect(useMapStore.getState().nav.currentNodeId).toBe(childId);
      // Arm the child (now outgoing) with a cached texture so the ascend can freeze it.
      useMapStore.setState((state) => ({ map: { ...state.map!, imageAssetHash: HASH, dims: { width: 40, height: 40 }, viewport: OUT_VIEWPORT } }));
      rememberBaseBlob(HASH, false, new Blob(['z']));

      useMapStore.getState().actions.goToTrailNode(0);

      const prev = useMapStore.getState().previousLevel!;
      expect(prev.kind).toBe('back');
      expect(prev.regions).toHaveLength(1);
      expect(prev.pins).toHaveLength(1);
      await settle();
   });

   it('captures nothing under reduced motion (instant swap)', async () => {
      const { region } = await armedRoot();
      (globalThis as unknown as { window: unknown }).window = { matchMedia: () => ({ matches: true }) };

      useMapStore.getState().actions.enterRegion(region);

      expect(useMapStore.getState().previousLevel).toBeNull();
      expect(created).toHaveLength(0); // no object-URL minted
      await settle();
   });

   it('captures nothing when no decoded blob is on hand (falls back to the plain swap)', async () => {
      const root = await createMap();
      const { region } = await createRegionWithChild(root.id, RECT.shape, RECT.transform, 'Area');
      useMapStore.getState().actions.point(root.id);
      await settle();
      // An imaged node, but its texture is NOT cached (e.g. still decoding): capture must not re-fetch/blank.
      useMapStore.setState((state) => ({ map: { ...state.map!, imageAssetHash: 'uncached', dims: { width: 10, height: 10 }, viewport: null } }));

      useMapStore.getState().actions.enterRegion(region);

      expect(useMapStore.getState().previousLevel).toBeNull();
      await settle();
   });

   it('does not capture on a revealNode jump', async () => {
      const { root, region } = await armedRoot();
      useMapStore.getState().actions.enterRegion(region);
      await settle();
      const childId = region.target.kind === 'owned' ? region.target.childMapId : '';
      expect(useMapStore.getState().nav.currentNodeId).toBe(childId);
      // Arm the outgoing (child) node with a texture, then jump back to root: a reveal never cross-dissolves.
      useMapStore.setState((state) => ({ map: { ...state.map!, imageAssetHash: HASH, dims: { width: 50, height: 50 }, viewport: OUT_VIEWPORT } }));
      rememberBaseBlob(HASH, false, new Blob(['y']));

      await useMapStore.getState().actions.revealNode([{ id: root, name: '', lineageRootId: root }]);
      await settle();

      expect(useMapStore.getState().nav.currentNodeId).toBe(root);
      expect(useMapStore.getState().previousLevel).toBeNull();
   });

   it('endTransition clears and revokes the frozen cover', async () => {
      useMapStore.setState({ previousLevel: { url: 'blob:frozen', bitmap: null, dims: { width: 1, height: 1 }, viewport: OUT_VIEWPORT, kind: 'enter', regions: [], pins: [], legend: [], brokenLinkRegionIds: [], chromeScale: 1 }, transition: { runId: 42, kind: 'enter', fromRect: null } });

      useMapStore.getState().actions.endTransition(42);

      expect(useMapStore.getState().previousLevel).toBeNull();
      expect(useMapStore.getState().transition).toBeNull();
      expect(revoked).toContain('blob:frozen');
   });
});
