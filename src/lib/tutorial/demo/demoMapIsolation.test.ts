// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// -- Under Test --
import { seedDemo, teardownDemo } from './demoContentHandler';
import { disposeDemoMap } from './demoMapBackend';
import { DEMO_MAP_CHILD_ID, DEMO_MAP_ID, DEMO_MAP_REGION_ID, isDemoId } from './demoSentinels';

// -- Map Data Layer Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { useMapStore } from '@/lib/stores/mapStore';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { WORKSPACE_KEY } from '@/lib/character/workspaceSession';

// -- Type Imports --
import type { MapNode, MapPoi, MapRegion } from '@/lib/types/map';
import type { MapAssetRecord } from '@/lib/maps/mapAssetRecords';
import type { MapTileRecord } from '@/lib/maps/mapTileRecords';

/*
 * THE MAP DEMO'S ISOLATION GUARANTEE, proven rather than argued: while the Maps lesson runs, NO map edit
 * reaches the user's real data - not a node/region/pin write, not the base image, not a tile - and not the
 * `localStorage` workspace. This seeds a real (fake-indexeddb) baseline across all five map tables, captures
 * a CONTENT HASH per table (a count would miss an in-place mutation) plus the serialized workspace, then
 * drives real map gestures on the demo (create a region, place a POI, draw a path, descend into the submap)
 * and asserts every hash and the workspace string are byte-identical to baseline both for a COMPLETE run and
 * an immediate SKIP. If this passes, the demo map is airtight; if it fails, the seam leaked.
 */

/** The five map tables, with their primary-key field, for a per-table content hash. */
const TABLES: { name: string; key: string }[] = [
   { name: 'maps', key: 'id' },
   { name: 'mapRegions', key: 'id' },
   { name: 'mapPins', key: 'id' },
   { name: 'mapAssets', key: 'hash' },
   { name: 'mapTiles', key: 'key' },
];

function installLocalStorageShim(): void {
   const store = new Map<string, string>();
   (globalThis as unknown as { localStorage: Storage }).localStorage = {
      get length() {
         return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      removeItem: (k: string) => void store.delete(k),
      setItem: (k: string, v: string) => void store.set(k, String(v)),
   };
}

/** A stable content hash of one table: rows sorted by primary key, blobs reduced to their size. */
async function hashTable(name: string, key: string): Promise<string> {
   const rows = await (db as unknown as Record<string, { toArray(): Promise<Record<string, unknown>[]> }>)[name].toArray();
   rows.sort((a, b) => String(a[key]).localeCompare(String(b[key])));
   return JSON.stringify(rows, (_field, value) => (value instanceof Blob ? `blob:${value.size}` : value));
}

/** Snapshots a content hash for every map table. */
async function snapshotTables(): Promise<Record<string, string>> {
   const snapshot: Record<string, string> = {};
   for (const { name, key } of TABLES) snapshot[name] = await hashTable(name, key);
   return snapshot;
}

/** Seeds one real row into every map table, so a leak moves a hash rather than merely appearing from empty. */
async function seedBaseline(): Promise<void> {
   const node: MapNode = { id: 'real-map', parentMapId: null, name: 'Real Map', imageAssetHash: 'real-hash', dims: { width: 100, height: 100 }, tileset: null, viewport: null, order: 1000, createdAt: 1000, updatedAt: 1000 };
   await db.maps.add(node);
   const region: MapRegion = { id: 'real-region', parentMapId: 'real-map', target: { kind: 'owned', childMapId: 'real-child' }, shape: { kind: 'rect' }, transform: { x: 10, y: 10, scaleX: 20, scaleY: 20, rotation: 0 }, label: 'Real', createdAt: 1000, updatedAt: 1000 };
   await db.mapRegions.add(region);
   const poi: MapPoi = { id: 'real-pin', mapId: 'real-map', kind: 'poi', x: 5, y: 5, name: 'Real Pin', order: 1000, createdAt: 1000, updatedAt: 1000 };
   await db.mapPins.add(poi);
   const asset: MapAssetRecord = { hash: 'real-hash', blob: new Blob(['real-image-bytes']), mime: 'image/webp', width: 100, height: 100, byteSize: 16, createdAt: 1000 };
   await db.mapAssets.add(asset);
   const tile: MapTileRecord = { key: 'real-hash/ov', sourceHash: 'real-hash', blob: new Blob(['real-tile-bytes']), byteSize: 15, createdAt: 1000 };
   await db.mapTiles.add(tile);
}

/** Resolves once the map singleton has loaded `mapId` (the store's async load can't be awaited directly). */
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

/** Asserts no row in any map table carries a demo-sentinel id (belt-and-suspenders on the content hashes). */
async function expectNoDemoRows(): Promise<void> {
   expect((await db.maps.toArray()).some((node) => isDemoId(node.id))).toBe(false);
   expect((await db.mapRegions.toArray()).some((region) => isDemoId(region.parentMapId))).toBe(false);
   expect((await db.mapPins.toArray()).some((pin) => isDemoId(pin.mapId))).toBe(false);
   expect((await db.mapAssets.toArray()).some((asset) => isDemoId(asset.hash))).toBe(false);
   expect((await db.mapTiles.toArray()).some((tile) => isDemoId(tile.sourceHash))).toBe(false);
}

beforeEach(async () => {
   installLocalStorageShim();
   for (const { name } of TABLES) await (db as unknown as Record<string, { clear(): Promise<void> }>)[name].clear();
   await db.meta.clear();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});

afterEach(async () => {
   useMapStore.getState().actions.point(null);
   disposeDemoMap();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   await new Promise((resolve) => setTimeout(resolve, 0));
});

describe('demo map zero-write invariant', () => {
   it('leaves every table + the workspace byte-identical through a COMPLETE run (create + place + draw + descend)', async () => {
      await seedBaseline();
      const baselineTables = await snapshotTables();
      const baselineWorkspace = localStorage.getItem(WORKSPACE_KEY);

      const handle = await seedDemo('map');
      expect(useTabManagerStore.getState().activeTabId).toBe(DEMO_MAP_ID);
      expect(useMapStore.getState().map?.id).toBe(DEMO_MAP_ID);
      // The fixture hydrated: its region + POI + path are on the root node.
      expect(useMapStore.getState().regions.length).toBeGreaterThan(0);
      expect(useMapStore.getState().pins.length).toBeGreaterThan(0);

      // Drive the real authoring gestures the tour teaches, each routed to the in-memory backend.
      await useMapStore.getState().actions.createRegionShape({ kind: 'rect' }, { x: 400, y: 400, scaleX: 150, scaleY: 120, rotation: 0 });
      await useMapStore.getState().actions.placePoi(300, 300);
      useMapStore.getState().actions.addPath([100, 100, 200, 200, 300, 260]);
      await new Promise((resolve) => setTimeout(resolve, 0)); // let the path's queued command settle

      // The new region + POI + path landed in memory (the map moved), and the workspace is still untouched
      // (the title-sync subscription skipped its persist because the tab title matched the root name).
      expect(useMapStore.getState().regions.length).toBeGreaterThan(1);
      expect(localStorage.getItem(WORKSPACE_KEY)).toBe(baselineWorkspace);

      // Descend into the fixture's pre-built submap - a real level change reading through the routed backend.
      const fixtureRegion = useMapStore.getState().regions.find((region) => region.id === DEMO_MAP_REGION_ID)!;
      useMapStore.getState().actions.enterRegion(fixtureRegion);
      await whenMapReady(DEMO_MAP_CHILD_ID);
      expect(useMapStore.getState().map?.id).toBe(DEMO_MAP_CHILD_ID);
      expect(useMapStore.getState().pins.length).toBeGreaterThan(0); // the child's own POI

      await teardownDemo(handle);

      // Every table and the workspace are byte-identical to baseline, and no demo row leaked.
      expect(await snapshotTables()).toEqual(baselineTables);
      expect(localStorage.getItem(WORKSPACE_KEY)).toBe(baselineWorkspace);
      await expectNoDemoRows();

      // Prior state restored exactly; the singleton no longer holds the demo.
      expect(useTabManagerStore.getState().openTabs).toEqual([]);
      expect(useTabManagerStore.getState().activeTabId).toBe(null);
      expect(useMapStore.getState().activeMapId).toBe(null);
   });

   it('leaves every table + the workspace byte-identical through a SKIP run (no interaction)', async () => {
      await seedBaseline();
      const baselineTables = await snapshotTables();
      const baselineWorkspace = localStorage.getItem(WORKSPACE_KEY);

      const handle = await seedDemo('map');
      await teardownDemo(handle); // immediate skip: no interaction

      expect(await snapshotTables()).toEqual(baselineTables);
      expect(localStorage.getItem(WORKSPACE_KEY)).toBe(baselineWorkspace);
      await expectNoDemoRows();
      expect(useMapStore.getState().activeMapId).toBe(null);
      expect(useTabManagerStore.getState().activeTabId).toBe(null);
   });

   it('round-trips region create/delete undo/redo on the demo, leaving real data untouched', async () => {
      await seedBaseline();
      const baselineTables = await snapshotTables();
      const baselineWorkspace = localStorage.getItem(WORKSPACE_KEY);

      const handle = await seedDemo('map');
      const map = () => useMapStore.getState();
      const seeded = map().regions.length;

      // Create a region, then undo it and redo it. The AddRegion command's undo captures the (possibly
      // populated) subtree and cascade-deletes it; its redo restores that snapshot verbatim. Both cross the
      // `mapCascade` bulk-write path, which must route to the in-memory backend, not real Dexie.
      await map().actions.createRegionShape({ kind: 'rect' }, { x: 500, y: 500, scaleX: 120, scaleY: 100, rotation: 0 });
      const created = map().regions.find((region) => region.id !== DEMO_MAP_REGION_ID)!;
      expect(map().regions.length).toBe(seeded + 1);

      await map().actions.undo();
      expect(map().regions.some((region) => region.id === created.id)).toBe(false);
      expect(map().regions.length).toBe(seeded);

      await map().actions.redo();
      expect(map().regions.some((region) => region.id === created.id)).toBe(true);
      expect(map().regions.length).toBe(seeded + 1);

      // Delete the PRE-SEEDED region (it owns a populated child submap), then undo and redo it. The DeleteRegion
      // command snapshots the whole subtree, cascade-deletes it, and restores it verbatim on undo.
      await map().actions.deleteRegion(DEMO_MAP_REGION_ID);
      expect(map().regions.some((region) => region.id === DEMO_MAP_REGION_ID)).toBe(false);

      await map().actions.undo();
      expect(map().regions.some((region) => region.id === DEMO_MAP_REGION_ID)).toBe(true);

      await map().actions.redo();
      expect(map().regions.some((region) => region.id === DEMO_MAP_REGION_ID)).toBe(false);

      await teardownDemo(handle);

      // Every table and the workspace are byte-identical to baseline, and no demo row leaked through cascade.
      expect(await snapshotTables()).toEqual(baselineTables);
      expect(localStorage.getItem(WORKSPACE_KEY)).toBe(baselineWorkspace);
      await expectNoDemoRows();
   });

   it('heals the workspace after a descent that persists the demo tab', async () => {
      await seedBaseline();
      const baselineTables = await snapshotTables();
      const baselineWorkspace = localStorage.getItem(WORKSPACE_KEY);

      const handle = await seedDemo('map');
      // Descending renames the tab's denorm title (to the submap's name), and the title-sync subscription
      // persists that - so the demo tab DOES reach localStorage mid-run.
      const fixtureRegion = useMapStore.getState().regions.find((region) => region.id === DEMO_MAP_REGION_ID)!;
      useMapStore.getState().actions.enterRegion(fixtureRegion);
      await whenMapReady(DEMO_MAP_CHILD_ID);
      expect(localStorage.getItem(WORKSPACE_KEY)).not.toBe(baselineWorkspace); // leak proven

      await teardownDemo(handle);

      // Teardown re-asserts the exact prior bytes: the leak is gone and every table is untouched.
      expect(localStorage.getItem(WORKSPACE_KEY)).toBe(baselineWorkspace);
      expect(await snapshotTables()).toEqual(baselineTables);
      await expectNoDemoRows();
   });
});
