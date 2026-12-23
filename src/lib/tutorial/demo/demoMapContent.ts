// -- Store Imports --
import { restoreActivePointers, useTabManagerStore } from '@/lib/character/tabManagerStore';
import { useMapStore } from '@/lib/stores/mapStore';

// -- Local Imports --
import { createDemoMap } from './demoMap';
import { disposeDemoMap, installDemoMap } from './demoMapBackend';
import { DEMO_MAP_ID } from './demoSentinels';
import { restoreWorkspaceBytes } from './restoreWorkspaceBytes';

// -- Type Imports --
import type { DemoHandle } from './demoContentHandler';

/*
 * The demo MAP takes the board's persist-then-resync seam, but its store is a module SINGLETON (only the active
 * map tab is resident), not a per-id registry instance: its whole node tree hydrates into a per-id in-memory
 * `mapRepository` backend keyed by the sentinel node prefix, and the singleton's own `point()` load path drives
 * it. Teardown re-points the singleton at the prior tab (or the menu) and drops the backend.
 */

/** Resolves once the map singleton has loaded `mapId` (the async node load `point` fires can't be awaited directly). */
function whenMapReady(mapId: string): Promise<void> {
   return new Promise((resolve) => {
      const settled = () => useMapStore.getState().status === 'ready' && useMapStore.getState().map?.id === mapId;
      if (settled()) return resolve();
      const unsubscribe = useMapStore.subscribe(() => {
         if (settled()) {
            unsubscribe();
            resolve();
         }
      });
   });
}

/** Seeds the demo MAP: a fixture in the in-memory map backend, loaded through the singleton's own `point` path. */
export async function seedDemoMap(prior: DemoHandle['prior'], priorWorkspaceRaw: string | null): Promise<DemoHandle> {
   // Load the whole tree into the per-id in-memory backend, then inject the tab (raw setState, so `localStorage`
   // is untouched) - carrying the root name as the tab title so the title-sync subscription skips its persist.
   const fixture = createDemoMap();
   const rootName = fixture.maps.find((node) => node.parentMapId === null)?.name;
   installDemoMap(fixture);
   useTabManagerStore.setState({
      openTabs: [...prior.openTabs, { id: DEMO_MAP_ID, type: 'map', title: rootName }],
      activeTabId: DEMO_MAP_ID,
   });
   // Park every registry for a map tab and point the singleton map store at the demo - the same load path a real
   // map takes, only the repositories read/write memory for these ids, never Dexie. Await the async node load.
   restoreActivePointers({ id: DEMO_MAP_ID, type: 'map' });
   await whenMapReady(DEMO_MAP_ID);

   return { kind: 'map', entities: [], prior, priorWorkspaceRaw };
}

/**
 * Tears the demo MAP down: re-point the singleton at the prior tab (raw setState bypasses `closeTab`, which reads
 * `db.items` and deletes subtrees), which also flushes the demo camera through the routed in-memory no-op; then
 * forget the demo tab's descent memory, drop the backend, and re-assert the prior workspace bytes verbatim.
 */
export async function teardownDemoMap(handle: DemoHandle): Promise<void> {
   useTabManagerStore.setState({ openTabs: handle.prior.openTabs, activeTabId: handle.prior.activeTabId });
   const priorTab = handle.prior.openTabs.find((tab) => tab.id === handle.prior.activeTabId) ?? null;
   restoreActivePointers(priorTab); // a non-map prior points the map store at null, clearing the demo
   useMapStore.getState().actions.forgetMapNav(DEMO_MAP_ID);
   disposeDemoMap();

   restoreWorkspaceBytes(handle.priorWorkspaceRaw);
}
