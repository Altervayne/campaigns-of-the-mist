// -- Test Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Under Test --
import { deleteMapDrawerItem, mintMapDrawerItem, shouldWarnOnTransientMapClose, syncMapItemName } from './mapDrawerItem';
import { isMapSubtreeEmpty } from './mapCascade';

// -- Data Layer Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { createMap, renameMap } from './mapRepository';
import { createRegionWithChild } from './mapRegionRepository';
import { createPoi } from './mapPinRepository';

/*
 * The map <-> drawer-item glue: the reference item is minted for a root, its denormalized name stays in sync,
 * emptiness is judged across the whole subtree, and the reference-aware delete reaps the whole subtree AND the
 * item row (not just the row - the point of not using the generic undoable item delete). Runs on fake-indexeddb.
 */

async function clearMapTables(): Promise<void> {
   await drawerDatabase.maps.clear();
   await drawerDatabase.mapRegions.clear();
   await drawerDatabase.mapPins.clear();
   await drawerDatabase.items.clear();
   await drawerDatabase.tagAssignments.clear();
}

beforeEach(clearMapTables);

describe('mintMapDrawerItem', () => {
   it('mints a NEUTRAL MAP item whose content is the root pointer only', async () => {
      const map = await createMap();
      const record = await mintMapDrawerItem({ rootMapId: map.id, name: map.name, parentFolderId: null });

      expect(record.type).toBe('MAP');
      expect(record.game).toBe('NEUTRAL');
      expect(record.content).toEqual({ rootMapId: map.id });
      expect((await getMapItemIdMap()).get(map.id)).toBe(record.id);
   });
});

describe('syncMapItemName', () => {
   it('updates the item name from a root rename (db.maps is the source)', async () => {
      const map = await createMap();
      const record = await mintMapDrawerItem({ rootMapId: map.id, name: map.name, parentFolderId: null });

      await renameMap(map.id, 'Cartography');
      await syncMapItemName(map.id, 'Cartography');

      expect((await drawerDatabase.items.get(record.id))?.name).toBe('Cartography');
   });

   it('is a no-op when no item references the root', async () => {
      const map = await createMap();
      await expect(syncMapItemName(map.id, 'orphan')).resolves.toBeUndefined();
   });
});

describe('isMapSubtreeEmpty', () => {
   it('is true for a blank map and false once a region is authored', async () => {
      const map = await createMap();
      expect(await isMapSubtreeEmpty(map.id)).toBe(true);

      await createRegionWithChild(map.id, { kind: 'rect' }, { x: 0, y: 0, scaleX: 100, scaleY: 100, rotation: 0 });
      expect(await isMapSubtreeEmpty(map.id)).toBe(false);
   });

   it('is false once a pin is placed', async () => {
      const map = await createMap();
      await createPoi({ mapId: map.id, x: 1, y: 2, name: 'Keep' });
      expect(await isMapSubtreeEmpty(map.id)).toBe(false);
   });
});

describe('shouldWarnOnTransientMapClose', () => {
   it('does not warn for an empty, not-importing map', async () => {
      const map = await createMap();
      expect(await shouldWarnOnTransientMapClose(map.id, false)).toBe(false);
   });

   it('warns once the subtree holds content', async () => {
      const map = await createMap();
      await createRegionWithChild(map.id, { kind: 'rect' }, { x: 0, y: 0, scaleX: 100, scaleY: 100, rotation: 0 });
      expect(await shouldWarnOnTransientMapClose(map.id, false)).toBe(true);
   });

   it('treats an in-flight import as non-empty (warns even on a still-empty subtree)', async () => {
      const map = await createMap();
      expect(await isMapSubtreeEmpty(map.id)).toBe(true);
      expect(await shouldWarnOnTransientMapClose(map.id, true)).toBe(true);
   });
});

describe('deleteMapDrawerItem', () => {
   it('reaps the whole subtree AND the drawer item row (non-undoable)', async () => {
      const map = await createMap();
      const record = await mintMapDrawerItem({ rootMapId: map.id, name: map.name, parentFolderId: null });
      const { region, child } = await createRegionWithChild(
         map.id,
         { kind: 'rect' },
         { x: 0, y: 0, scaleX: 100, scaleY: 100, rotation: 0 },
      );
      const pin = await createPoi({ mapId: map.id, x: 3, y: 4, name: 'Tavern' });

      await deleteMapDrawerItem(map.id, record.id);

      // Nothing survives: the map tree AND the reference row are gone (unlike the generic delete, whose undo
      // would restore only the row and orphan these).
      expect(await drawerDatabase.maps.get(map.id)).toBeUndefined();
      expect(await drawerDatabase.maps.get(child.id)).toBeUndefined();
      expect(await drawerDatabase.mapRegions.get(region.id)).toBeUndefined();
      expect(await drawerDatabase.mapPins.get(pin.id)).toBeUndefined();
      expect(await drawerDatabase.items.get(record.id)).toBeUndefined();
   });

   it('is idempotent on an already-removed item row', async () => {
      const map = await createMap();
      const record = await mintMapDrawerItem({ rootMapId: map.id, name: map.name, parentFolderId: null });
      await deleteMapDrawerItem(map.id, record.id);
      await expect(deleteMapDrawerItem(map.id, record.id)).resolves.toBeUndefined();
   });
});
