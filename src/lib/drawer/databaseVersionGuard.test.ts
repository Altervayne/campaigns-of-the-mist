// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Type Imports --
import type { DrawerDatabase } from './drawerDatabase';
import type { NoteRecord } from '@/lib/notes/noteRecords';

/*
 * Two connections to one fake-indexeddb database stand in for two tabs. Modules are reset per test because
 * the guard's status is module state: a page never leaves the blocked state without reloading.
 */

const DATABASE_NAME = 'CharactersOfTheMistDrawerDatabase';
const NEWER_VERSION = 14;

const note = (id: string, body = 'text'): NoteRecord =>
   ({ id, title: 'Scratch', body, updatedAt: 1, drawerItemId: null, schemaVersion: 1 });

let connections: DrawerDatabase[] = [];
let module: typeof import('./drawerDatabase');
let guard: typeof import('./databaseVersionGuard');

/** A tab running this version. */
function openTab(): DrawerDatabase {
   const db = new module.DrawerDatabase();
   connections.push(db);
   return db;
}

/** A tab running a later release, whose schema adds `stores`. */
function openNewerTab(stores: Record<string, string> = { containers: 'id' }): DrawerDatabase {
   const db = new module.DrawerDatabase();
   db.version(NEWER_VERSION).stores(stores);
   connections.push(db);
   return db;
}

const deleteDatabase = (): Promise<void> => new Promise((resolve, reject) => {
   const request = indexedDB.deleteDatabase(DATABASE_NAME);
   request.onsuccess = () => resolve();
   request.onerror = () => reject(request.error);
});

/** Reads the installed database without Dexie: its native version, stores and note indexes. */
const inspectInstalled = (): Promise<{ version: number; stores: string[]; noteIndexes: string[] }> => new Promise((resolve, reject) => {
   const request = indexedDB.open(DATABASE_NAME);
   request.onerror = () => reject(request.error);
   request.onsuccess = () => {
      const native = request.result;
      const noteIndexes = [...native.transaction('notes').objectStore('notes').indexNames];
      resolve({ version: native.version, stores: [...native.objectStoreNames], noteIndexes });
      native.close();
   };
});

beforeEach(async () => {
   vi.resetModules();
   vi.spyOn(console, 'warn').mockImplementation(() => {});
   module = await import('./drawerDatabase');
   guard = await import('./databaseVersionGuard');
   connections = [];
});

afterEach(async () => {
   for (const db of connections) db.close({ disableAutoOpen: true });
   await deleteDatabase();
   vi.restoreAllMocks();
});

describe('an open tab overtaken by a newer version', () => {
   it('closes for good and lets the upgrade complete', async () => {
      const oldTab = openTab();
      await oldTab.notes.add(note('before'));

      const newTab = openNewerTab();
      await newTab.open();

      expect((await inspectInstalled()).version).toBe(NEWER_VERSION * 10);
      expect(guard.getNewerVersionReason()).toBe('upgraded-elsewhere');
      expect(oldTab.isOpen()).toBe(false);
      await expect(oldTab.notes.add(note('late'))).rejects.toThrow();
      await expect(oldTab.open()).rejects.toThrow();
      expect((await newTab.notes.toArray()).map((row) => row.id)).toEqual(['before']);
   });

   it('saves an edit whose autosave is still pending', async () => {
      const oldTab = openTab();
      await oldTab.notes.add(note('n1', 'old'));
      setTimeout(() => { void oldTab.notes.update('n1', { body: 'typed last' }); }, 500);

      const newTab = openNewerTab();
      await newTab.open();

      expect((await newTab.notes.get('n1'))?.body).toBe('typed last');
   });

   it('lands a save made of several transactions in a row', async () => {
      const oldTab = openTab();
      await oldTab.notes.add(note('n1', '0'));
      setTimeout(() => {
         void (async () => {
            for (let step = 1; step <= 10; step += 1) {
               await oldTab.notes.get('n1');
               await oldTab.notes.update('n1', { body: String(step) });
            }
         })();
      }, 598);

      const newTab = openNewerTab();
      await newTab.open();

      expect((await newTab.notes.get('n1'))?.body).toBe('10');
   });

   it('stops waiting at the deadline when saves never settle', async () => {
      const oldTab = openTab();
      await oldTab.open();
      vi.spyOn(oldTab, 'transaction').mockReturnValue(new Promise(() => {}) as never);

      const newTab = openNewerTab();
      await newTab.open();

      expect(newTab.isOpen()).toBe(true);
      expect(oldTab.isOpen()).toBe(false);
   });

   it('notifies subscribers once', async () => {
      const oldTab = openTab();
      await oldTab.open();
      const listener = vi.fn();
      guard.subscribeToNewerVersion(listener);

      await openNewerTab().open();

      expect(listener).toHaveBeenCalledTimes(1);
   });
});

describe('opening a newer installed database', () => {
   it('closes without altering it', async () => {
      const newTab = openNewerTab({ containers: 'id', notes: 'id' });
      await newTab.notes.add(note('kept'));
      newTab.close({ disableAutoOpen: true });
      const before = await inspectInstalled();

      const oldTab = openTab();
      await expect(oldTab.notes.toArray()).rejects.toThrow();
      await expect(oldTab.notes.add(note('late'))).rejects.toThrow();
      await expect(oldTab.open()).rejects.toThrow();

      expect(guard.getNewerVersionReason()).toBe('newer-installed');
      expect(await inspectInstalled()).toEqual(before);
      expect(before.noteIndexes).toEqual([]);
      const reopened = openNewerTab({ containers: 'id', notes: 'id' });
      expect((await reopened.notes.toArray()).map((row) => row.id)).toEqual(['kept']);
   });
});

describe('without a real version difference', () => {
   it('leaves two tabs of the same version working', async () => {
      const first = openTab();
      const second = openTab();
      await first.notes.add(note('a'));
      await second.notes.add(note('b'));

      expect(await first.notes.count()).toBe(2);
      expect(guard.getNewerVersionReason()).toBeNull();
   });

   it('lets another tab delete the database, and reopens afterwards', async () => {
      const first = openTab();
      const second = openTab();
      await first.notes.add(note('a'));
      await second.open();

      await second.delete();

      expect(await first.notes.count()).toBe(0);
      expect(guard.getNewerVersionReason()).toBeNull();
   });

   it('upgrades an older installed database', async () => {
      await new Promise<void>((resolve) => {
         const request = indexedDB.open(DATABASE_NAME, 10);
         request.onupgradeneeded = () => {
            const native = request.result;
            const folders = native.createObjectStore('folders', { keyPath: 'id' });
            folders.createIndex('parentFolderId', 'parentFolderId');
            folders.createIndex('[parentFolderId+order]', ['parentFolderId', 'order']);
            const items = native.createObjectStore('items', { keyPath: 'id' });
            for (const name of ['parentFolderId', 'game', 'type']) items.createIndex(name, name);
            items.createIndex('[parentFolderId+order]', ['parentFolderId', 'order']);
            native.createObjectStore('meta', { keyPath: 'key' });
         };
         request.onsuccess = () => { request.result.close(); resolve(); };
      });

      const tab = openTab();
      await tab.notes.add(note('a'));

      expect(await tab.notes.count()).toBe(1);
      expect(guard.getNewerVersionReason()).toBeNull();
   });

   it('ignores the version step of a Dexie schema repair', async () => {
      const first = openTab();
      await first.open();
      await new Promise<void>((resolve) => {
         const request = indexedDB.open(DATABASE_NAME, first.verno * 10 + 1);
         request.onsuccess = () => { request.result.close(); resolve(); };
      });

      expect(await first.notes.count()).toBe(0);
      expect(guard.getNewerVersionReason()).toBeNull();
   });
});
