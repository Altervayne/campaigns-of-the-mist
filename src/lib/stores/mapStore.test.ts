// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { useMapStore } from './mapStore';
import { createMap, getMap } from '@/lib/maps/mapRepository';
import { createQuickPin } from '@/lib/maps/mapPinRepository';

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
