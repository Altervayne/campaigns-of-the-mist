// -- Library Imports --
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { DrawerDatabase } from './drawerDatabase';
import { clearAllDrawerData } from './drawerRepository';
import { installDrawerItemChangeHooks } from './drawerItemChangeHooks';
import { subscribeDrawerItemChanges, type DrawerItemChange } from './drawerItemChangeBus';

// -- Type Imports --
import type { DrawerItemRecord } from './drawerRecords';
import type { DrawerItemContent } from '@/lib/types/drawer';

/*
 * The drawer item change signal against fake-indexeddb, on a database instance built by the test: one emit
 * per committed transaction carrying every touched id, never before the commit, nothing on abort.
 */

const db = new DrawerDatabase();
installDrawerItemChangeHooks(db);

function record(id: string, name = id): DrawerItemRecord {
   return {
      id,
      name,
      parentFolderId: 'root',
      order: 0,
      game: 'NEUTRAL',
      type: 'STATUS_TRACKER',
      createdAt: 0,
      updatedAt: 0,
      content: { trackerType: 'STATUS', name } as unknown as DrawerItemContent,
   };
}

let changes: DrawerItemChange[] = [];
let unsubscribe: () => void = () => {};

beforeEach(async () => {
   await db.items.clear();
   changes = [];
   unsubscribe = subscribeDrawerItemChanges((change) => {
      changes.push(change);
   });
});

afterEach(() => {
   unsubscribe();
});

afterAll(() => {
   db.close();
});

describe('drawer item change hooks', () => {
   it('emits an update after the commit, not before', async () => {
      await db.items.add(record('a'));
      changes = [];

      await db.transaction('rw', db.items, async () => {
         await db.items.update('a', { name: 'renamed' });
         expect(changes).toHaveLength(0);
      });

      expect(changes).toHaveLength(1);
      expect([...changes[0].ids]).toEqual(['a']);
      expect(changes[0].all).toBe(false);
   });

   it('emits once with every id touched in one transaction, nested scopes included', async () => {
      await db.items.bulkAdd([record('a'), record('b')]);
      changes = [];

      await db.transaction('rw', db.items, async () => {
         await db.items.update('a', { name: 'a2' });
         await db.items.delete('b');
         await db.transaction('rw', db.items, async () => {
            await db.items.add(record('c'));
         });
         expect(changes).toHaveLength(0);
      });

      expect(changes).toHaveLength(1);
      expect([...changes[0].ids].sort()).toEqual(['a', 'b', 'c']);
   });

   it('emits nothing for an aborted transaction', async () => {
      await db.items.add(record('a'));
      changes = [];

      await expect(
         db.transaction('rw', db.items, async () => {
            await db.items.update('a', { name: 'lost' });
            await db.items.add(record('b'));
            throw new Error('abort');
         }),
      ).rejects.toThrow('abort');

      expect(changes).toHaveLength(0);
      expect((await db.items.get('a'))?.name).toBe('a');
   });

   it('emits a delete outside an explicit transaction', async () => {
      await db.items.add(record('a'));
      changes = [];

      await db.items.delete('a');

      expect(changes).toHaveLength(1);
      expect([...changes[0].ids]).toEqual(['a']);
   });

   it('emits every id of a bulkAdd in one change', async () => {
      await db.items.bulkAdd([record('a'), record('b'), record('c')]);

      expect(changes).toHaveLength(1);
      expect([...changes[0].ids].sort()).toEqual(['a', 'b', 'c']);
   });

   it('never registers twice on one instance', async () => {
      installDrawerItemChangeHooks(db);

      await db.items.add(record('a'));

      expect(changes).toHaveLength(1);
   });

   it('keeps the write and the other listeners when a listener throws', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const stopThrowing = subscribeDrawerItemChanges(() => {
         throw new Error('listener failure');
      });
      const late: DrawerItemChange[] = [];
      const stopLate = subscribeDrawerItemChanges((change) => {
         late.push(change);
      });

      await db.items.add(record('a'));

      expect(await db.items.get('a')).toBeDefined();
      expect(changes).toHaveLength(1);
      expect(late).toHaveLength(1);
      stopThrowing();
      stopLate();
      consoleError.mockRestore();
   });
});

describe('clearAllDrawerData', () => {
   it('emits a whole-store change after the clear', async () => {
      await db.items.add(record('a'));
      changes = [];

      await clearAllDrawerData();

      expect(changes.some((change) => change.all)).toBe(true);
      expect(await db.items.count()).toBe(0);
   });
});
