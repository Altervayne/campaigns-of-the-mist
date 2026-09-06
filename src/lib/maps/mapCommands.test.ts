// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { createMap, getMap, updateRootLegend } from './mapRepository';
import { createRegionWithChild, getRegion } from './mapRegionRepository';
import { createPoi, createQuickPin, getPin } from './mapPinRepository';
import { assignTag, createTag, getTagsForEntity } from '@/lib/tags/tagRepository';
import {
   createAddPinCommand,
   createAddRegionCommand,
   createDeletePinCommand,
   createDeleteQuickPinTypeCommand,
   createDeleteRegionCommand,
   createNodeFieldCommand,
   createPinRowCommand,
   createPromotePinCommand,
   createRegionRowCommand,
} from './mapCommands';

// -- Type Imports --
import type { MapMeasurement, MapNode, MapPath, MapRegion, QuickPinType } from '@/lib/types/map';

/*
 * do/undo/redo round-trips for the reversible map operations, over the map repositories (fake-indexeddb).
 * Each command's do()/undo()/redo() must land persisted state exactly, with id-stability across redo for the
 * verbatim creates. Called directly (no engine) - the engine's stack/coalescing behaviour is covered
 * separately; these prove the persistence delta of each factory.
 */

const PATH: MapPath = { id: 'p1', points: [0, 0, 10, 10], smoothness: 0.5, lineStyle: 'solid', width: 3 };
const MEASUREMENT: MapMeasurement = { id: 'm1', kind: 'ruler', points: [0, 0, 20, 0] };

beforeEach(async () => {
   await Promise.all([db.maps.clear(), db.mapRegions.clear(), db.mapPins.clear(), db.tags.clear(), db.tagAssignments.clear()]);
});

describe('node-field commands', () => {
   it('paths: do writes the after-array, undo restores before, redo re-applies', async () => {
      const node = await createMap();
      const command = createNodeFieldCommand(node.id, 'paths', [], [PATH]);

      await command.do();
      expect((await getMap(node.id))?.paths).toEqual([PATH]);

      await command.undo();
      expect((await getMap(node.id))?.paths).toEqual([]);

      await command.do();
      expect((await getMap(node.id))?.paths).toEqual([PATH]);
   });

   it('measurements: round-trips a whole-array edit', async () => {
      const node = await createMap();
      const before = [MEASUREMENT];
      const after: MapMeasurement[] = [];
      await db.maps.update(node.id, { measurements: before });

      const command = createNodeFieldCommand(node.id, 'measurements', before, after);
      await command.do();
      expect((await getMap(node.id))?.measurements).toEqual(after);

      await command.undo();
      expect((await getMap(node.id))?.measurements).toEqual(before);
   });
});

describe('region-row commands', () => {
   it('move: undo restores the original transform, redo re-applies', async () => {
      const root = await createMap();
      const { region } = await createRegionWithChild(root.id, { kind: 'rect' }, { x: 0, y: 0, scaleX: 100, scaleY: 100, rotation: 0 });
      const after = { x: 50, y: 60, scaleX: 100, scaleY: 100, rotation: 0 };

      const command = createRegionRowCommand(region.id, { transform: region.transform }, { transform: after }, { coalesceKey: `region-move:${region.id}` });
      await command.do();
      expect((await getRegion(region.id))?.transform).toEqual(after);

      await command.undo();
      expect((await getRegion(region.id))?.transform).toEqual(region.transform);

      await command.do();
      expect((await getRegion(region.id))?.transform).toEqual(after);
   });

   it('detail with a label change reverts the region label AND the child map name together', async () => {
      const root = await createMap();
      const { region, child } = await createRegionWithChild(root.id, { kind: 'rect' }, { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 }, 'Old');
      await getMap(child.id); // child name starts at its default

      const command = createRegionRowCommand(
         region.id,
         { label: 'Old' },
         { label: 'New' },
         { childRename: { childMapId: child.id, before: child.name, after: 'New' } },
      );
      await command.do();
      expect((await getRegion(region.id))?.label).toBe('New');
      expect((await getMap(child.id))?.name).toBe('New');

      await command.undo();
      expect((await getRegion(region.id))?.label).toBe('Old');
      expect((await getMap(child.id))?.name).toBe(child.name);
   });
});

describe('pin-row commands', () => {
   it('move: undo restores the original position, redo re-applies', async () => {
      const node = await createMap();
      const poi = await createPoi({ mapId: node.id, x: 5, y: 6, name: 'P' });

      const command = createPinRowCommand(poi.id, { x: poi.x, y: poi.y }, { x: 100, y: 200 }, { coalesceKey: `pin-move:${poi.id}` });
      await command.do();
      expect(await getPin(poi.id)).toMatchObject({ x: 100, y: 200 });

      await command.undo();
      expect(await getPin(poi.id)).toMatchObject({ x: 5, y: 6 });

      await command.do();
      expect(await getPin(poi.id)).toMatchObject({ x: 100, y: 200 });
   });

   it('detail: undo restores the patched fields', async () => {
      const node = await createMap();
      const poi = await createPoi({ mapId: node.id, x: 0, y: 0, name: 'Original' });

      const command = createPinRowCommand(poi.id, { name: 'Original' }, { name: 'Renamed' });
      await command.do();
      expect(await getPin(poi.id)).toMatchObject({ name: 'Renamed' });

      await command.undo();
      expect(await getPin(poi.id)).toMatchObject({ name: 'Original' });
   });
});

describe('verbatim create commands', () => {
   it('add pin: do puts the row, undo deletes it, redo re-puts the same id', async () => {
      const node = await createMap();
      const poi = await createPoi({ mapId: node.id, x: 1, y: 2, name: 'Kept' });

      const command = createAddPinCommand(poi);
      await command.do();
      expect(await getPin(poi.id)).toMatchObject({ id: poi.id, name: 'Kept' });

      await command.undo();
      expect(await getPin(poi.id)).toBeUndefined();

      await command.do();
      expect(await getPin(poi.id)).toMatchObject({ id: poi.id, name: 'Kept' }); // id-stable
   });

   it('add region: do puts region + child, undo removes both, redo re-creates both', async () => {
      const root = await createMap();
      const now = Date.now();
      const child: MapNode = { id: 'child-1', parentMapId: root.id, name: 'Area', imageAssetHash: null, dims: null, tileset: null, viewport: null, order: now, createdAt: now, updatedAt: now };
      const region: MapRegion = { id: 'region-1', parentMapId: root.id, target: { kind: 'owned', childMapId: child.id }, shape: { kind: 'rect' }, transform: { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 }, label: 'Area', createdAt: now, updatedAt: now };

      const command = createAddRegionCommand(region, child);
      await command.do();
      expect(await getRegion(region.id)).toMatchObject({ id: region.id });
      expect(await getMap(child.id)).toMatchObject({ id: child.id });

      await command.undo();
      expect(await getRegion(region.id)).toBeUndefined();
      expect(await getMap(child.id)).toBeUndefined();

      await command.do();
      expect(await getRegion(region.id)).toMatchObject({ id: region.id }); // id-stable
      expect(await getMap(child.id)).toMatchObject({ id: child.id });
   });
});

describe('reversible delete commands', () => {
   it('delete POI: undo revives the row AND its tag assignments, redo re-reaps', async () => {
      const node = await createMap();
      const poi = await createPoi({ mapId: node.id, x: 3, y: 4, name: 'Tavern' });
      const tag = await createTag({ name: 'Faction', icon: 'tag' });
      await assignTag('mapLocation', poi.id, tag.id);

      const command = createDeletePinCommand(poi);
      await command.do();
      expect(await getPin(poi.id)).toBeUndefined();
      expect(await db.tagAssignments.count()).toBe(0); // join reaped with the POI

      await command.undo();
      expect(await getPin(poi.id)).toMatchObject({ id: poi.id, name: 'Tavern' }); // id-stable
      expect(await getTagsForEntity('mapLocation', poi.id)).toHaveLength(1); // tag link restored

      await command.do();
      expect(await getPin(poi.id)).toBeUndefined();
      expect(await db.tagAssignments.count()).toBe(0);
   });

   it('delete quick pin: round-trips the row (no joins)', async () => {
      const node = await createMap();
      const stamp = await createQuickPin({ mapId: node.id, legendKey: 'trap', x: 1, y: 1 });

      const command = createDeletePinCommand(stamp);
      await command.do();
      expect(await getPin(stamp.id)).toBeUndefined();

      await command.undo();
      expect(await getPin(stamp.id)).toMatchObject({ id: stamp.id, legendKey: 'trap' });
   });

   it('delete region: undo restores the child subtree (maps/regions/pins + tags), ids stable', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const { region, child } = await createRegionWithChild(root.id, { kind: 'rect' }, { x: 50, y: 50, scaleX: 100, scaleY: 100, rotation: 0 }, 'Duchy');
      const { region: deepRegion, child: grandchild } = await createRegionWithChild(child.id, { kind: 'rect' }, { x: 5, y: 5, scaleX: 10, scaleY: 10, rotation: 0 }, 'Town');
      const childPoi = await createPoi({ mapId: child.id, x: 20, y: 20, name: 'Vault' });
      const tag = await createTag({ name: 'Faction', icon: 'tag' });
      await assignTag('mapLocation', region.id, tag.id); // the deleted region is a place
      await assignTag('mapLocation', childPoi.id, tag.id); // a POI inside the subtree

      const command = createDeleteRegionCommand(region.id);
      await command.do();
      expect(await getMap(child.id)).toBeUndefined();
      expect(await getMap(grandchild.id)).toBeUndefined();
      expect(await getRegion(region.id)).toBeUndefined();
      expect(await getRegion(deepRegion.id)).toBeUndefined();
      expect(await getPin(childPoi.id)).toBeUndefined();
      expect(await db.tagAssignments.count()).toBe(0);

      await command.undo();
      expect(await getMap(child.id)).toMatchObject({ id: child.id });
      expect(await getMap(grandchild.id)).toMatchObject({ id: grandchild.id });
      expect(await getRegion(region.id)).toMatchObject({ id: region.id });
      expect(await getRegion(deepRegion.id)).toMatchObject({ id: deepRegion.id });
      expect(await getPin(childPoi.id)).toMatchObject({ id: childPoi.id, name: 'Vault' });
      expect(await getTagsForEntity('mapLocation', region.id)).toHaveLength(1); // region's tag link restored
      expect(await getTagsForEntity('mapLocation', childPoi.id)).toHaveLength(1); // subtree POI's tag link restored

      await command.do(); // redo re-cascades cleanly
      expect(await getMap(child.id)).toBeUndefined();
      expect(await db.tagAssignments.count()).toBe(0);
   });

   it('delete quick-pin type: undo restores the type at its slot AND every stamp tree-wide', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const { child } = await createRegionWithChild(root.id, { kind: 'rect' }, { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 }, 'Duchy');
      const typeA: QuickPinType = { key: 'a', shape: 'dot', color: '#f00', label: 'Trap' };
      const typeB: QuickPinType = { key: 'b', shape: 'ring', color: '#0f0', label: 'Loot' };
      await updateRootLegend(root.id, [typeA, typeB]);
      const rootStamp = await createQuickPin({ mapId: root.id, legendKey: 'b', x: 1, y: 1 });
      const childStamp = await createQuickPin({ mapId: child.id, legendKey: 'b', x: 2, y: 2 });
      await createQuickPin({ mapId: root.id, legendKey: 'a', x: 3, y: 3 }); // a stamp of a DIFFERENT type, untouched

      const command = createDeleteQuickPinTypeCommand(root.id, 'b');
      await command.do();
      expect((await getMap(root.id))?.legend).toEqual([typeA]); // type B stripped
      expect(await getPin(rootStamp.id)).toBeUndefined();
      expect(await getPin(childStamp.id)).toBeUndefined();
      expect(await db.mapPins.count()).toBe(1); // the type-A stamp survives

      await command.undo();
      expect((await getMap(root.id))?.legend).toEqual([typeA, typeB]); // reinserted at its slot
      expect(await getPin(rootStamp.id)).toMatchObject({ id: rootStamp.id, legendKey: 'b' });
      expect(await getPin(childStamp.id)).toMatchObject({ id: childStamp.id, legendKey: 'b' });

      await command.do(); // redo strips it again
      expect((await getMap(root.id))?.legend).toEqual([typeA]);
      expect(await db.mapPins.count()).toBe(1);
   });
});

describe('promote pin command', () => {
   it('promote: do swaps stamp for POI, undo restores the stamp, redo re-promotes (ids stable)', async () => {
      const node = await createMap();
      const stamp = await createQuickPin({ mapId: node.id, legendKey: 'trap', x: 7, y: 8 });
      // The action mints (and persists) the POI before the command runs; it snapshots the type's icon+colour.
      const poi = await createPoi({ mapId: node.id, x: stamp.x, y: stamp.y, name: 'New point', color: '#ef4444', icon: 'map-pinned' });

      const command = createPromotePinCommand(stamp, poi);
      await command.do();
      expect(await getPin(stamp.id)).toBeUndefined();
      expect(await getPin(poi.id)).toMatchObject({ id: poi.id, kind: 'poi', x: 7, y: 8, color: '#ef4444', icon: 'map-pinned' });

      await command.undo();
      expect(await getPin(poi.id)).toBeUndefined();
      expect(await getPin(stamp.id)).toMatchObject({ id: stamp.id, kind: 'quick', legendKey: 'trap', x: 7, y: 8 });

      await command.do(); // redo re-promotes, same ids
      expect(await getPin(stamp.id)).toBeUndefined();
      expect(await getPin(poi.id)).toMatchObject({ id: poi.id, kind: 'poi', icon: 'map-pinned' });
      expect(await db.mapPins.count()).toBe(1); // exactly one row at every step
   });
});

describe('create-region orphan fix', () => {
   it('undo of a created-then-populated region removes the whole subtree; redo restores it populated', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const now = Date.now();
      const child: MapNode = { id: 'child-x', parentMapId: root.id, name: 'Area', imageAssetHash: null, dims: null, tileset: null, viewport: null, order: now, createdAt: now, updatedAt: now };
      const region: MapRegion = { id: 'region-x', parentMapId: root.id, target: { kind: 'owned', childMapId: child.id }, shape: { kind: 'rect' }, transform: { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 }, label: 'Area', createdAt: now, updatedAt: now };

      const command = createAddRegionCommand(region, child);
      await command.do(); // the region + empty child land

      // The user enters the child and populates it: a sub-region (with its own grandchild) and a POI.
      const { region: subRegion, child: grandchild } = await createRegionWithChild(child.id, { kind: 'rect' }, { x: 1, y: 1, scaleX: 5, scaleY: 5, rotation: 0 }, 'Nook');
      const poi = await createPoi({ mapId: child.id, x: 2, y: 2, name: 'Well' });

      await command.undo(); // must reap the populated subtree, not orphan it
      expect(await getRegion(region.id)).toBeUndefined();
      expect(await getMap(child.id)).toBeUndefined();
      expect(await getRegion(subRegion.id)).toBeUndefined();
      expect(await getMap(grandchild.id)).toBeUndefined();
      expect(await getPin(poi.id)).toBeUndefined();
      expect(await db.maps.count()).toBe(1); // only the root remains
      expect(await db.mapRegions.count()).toBe(0);
      expect(await db.mapPins.count()).toBe(0);

      await command.do(); // redo restores the populated subtree, ids stable
      expect(await getRegion(region.id)).toMatchObject({ id: region.id });
      expect(await getMap(child.id)).toMatchObject({ id: child.id });
      expect(await getRegion(subRegion.id)).toMatchObject({ id: subRegion.id });
      expect(await getMap(grandchild.id)).toMatchObject({ id: grandchild.id });
      expect(await getPin(poi.id)).toMatchObject({ id: poi.id, name: 'Well' });
   });
});
