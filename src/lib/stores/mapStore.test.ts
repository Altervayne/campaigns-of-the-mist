// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { useMapStore } from './mapStore';
import { useTagsStore } from './tagsStore';
import { createMap, getMap } from '@/lib/maps/mapRepository';
import { createQuickPin } from '@/lib/maps/mapPinRepository';
import { createRegionWithChild, getRegionByChild } from '@/lib/maps/mapRegionRepository';
import { regionShapeFromBounds, DEFAULT_REGULAR_SIDES } from '@/lib/maps/regionAuthoring';
import { mintMapDrawerItem } from '@/lib/maps/mapDrawerItem';
import { getItem, getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { displayedRootId } from '@/lib/maps/mapNavigation';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';
import type { MapRegion } from '@/lib/types/map';

/** A minimal live-tag stand-in for driving the store's tags-revision prune subscription. */
const liveTag = (id: string): TagRecord => ({ id } as TagRecord);

/*
 * The map store's quick-pin legend surface against fake-indexeddb: a legend TYPE lives tree-wide on the root
 * node, arming/creating/patching/deleting it flows through the store, and the dim-not-hide filter is store
 * state (a fade), never a stamp delete. Stamps carry only a `legendKey`, so a delete must reap them tree-wide.
 */

/** Lets the store's async loads (point -> loadNode/loadLegend) and fire-and-forget persists settle. */
async function settle(): Promise<void> {
   await new Promise((resolve) => setTimeout(resolve, 0));
   await new Promise((resolve) => setTimeout(resolve, 0));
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
      await settle();

      expect(useMapStore.getState().viewLocked).toBe(false);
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
