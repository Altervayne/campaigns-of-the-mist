// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createPoi, deletePin, getPin, listPins, movePin, updatePoi } from './mapPinRepository';
import { assignTag, createTag } from '@/lib/tags/tagRepository';

/*
 * The pin repository against fake-indexeddb: POI CRUD, the read-time validity filter (a malformed row is
 * ignored, never crashes a read), and the delete path reaping a POI's `mapLocation` tag assignments.
 */

beforeEach(async () => {
   await Promise.all([drawerDatabase.mapPins.clear(), drawerDatabase.tags.clear(), drawerDatabase.tagAssignments.clear()]);
});

describe('mapPinRepository', () => {
   it('creates a POI and lists it back', async () => {
      const poi = await createPoi({ mapId: 'm1', x: 100, y: 200, name: 'Keep' });
      expect(poi.kind).toBe('poi');
      const pins = await listPins('m1');
      expect(pins).toHaveLength(1);
      expect(pins[0].id).toBe(poi.id);
      expect(await getPin(poi.id)).toBeTruthy();
   });

   it('patches, moves, and scopes by mapId', async () => {
      const a = await createPoi({ mapId: 'm1', x: 0, y: 0, name: 'A' });
      await createPoi({ mapId: 'm2', x: 0, y: 0, name: 'B' });
      await updatePoi(a.id, { name: 'Renamed', target: 'cotm://board/xyz', color: '#ef4444' });
      await movePin(a.id, 50, 60);
      const [reloaded] = await listPins('m1');
      expect(reloaded.kind === 'poi' && reloaded.name).toBe('Renamed');
      expect(reloaded.x).toBe(50);
      expect(reloaded.y).toBe(60);
      expect(reloaded.kind === 'poi' && reloaded.target).toBe('cotm://board/xyz');
      expect(await listPins('m2')).toHaveLength(1); // other map untouched
   });

   it('ignores an invalid row on read (no crash)', async () => {
      await createPoi({ mapId: 'm1', x: 10, y: 10, name: 'Good' });
      // A malformed row (no kind, no position) - never written by the app, but must be tolerated.
      await drawerDatabase.mapPins.add({ id: 'bad', mapId: 'm1' } as never);
      const pins = await listPins('m1');
      expect(pins).toHaveLength(1);
      expect(pins[0].id).not.toBe('bad');
      expect(await getPin('bad')).toBeUndefined();
   });

   it('reaps a POI\'s tag assignments when the pin is deleted', async () => {
      const poi = await createPoi({ mapId: 'm1', x: 0, y: 0, name: 'Tagged' });
      const tag = await createTag({ name: 'Faction', icon: 'tag' });
      await assignTag('mapLocation', poi.id, tag.id);
      expect(await drawerDatabase.tagAssignments.count()).toBe(1);

      await deletePin(poi.id);

      expect(await drawerDatabase.mapPins.count()).toBe(0);
      expect(await drawerDatabase.tagAssignments.count()).toBe(0); // no dangling mapLocation link
   });
});
