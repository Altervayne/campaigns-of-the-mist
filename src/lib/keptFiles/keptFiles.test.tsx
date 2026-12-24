// @vitest-environment jsdom

// -- Library Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

const { toast, limit } = vi.hoisted(() => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn() }),
   limit: { value: 200_000_000 },
}));
const t = vi.hoisted(() => (key: string, values?: object) => (values ? `${key} ${JSON.stringify(values)}` : key));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }), initReactI18next: { type: '3rdParty', init: () => {} } }));
vi.mock('./embeddedFileLimit', async (original) => {
   const actual = await original<typeof import('./embeddedFileLimit')>();
   return { ...actual, get EMBEDDED_BASE64_LIMIT() { return limit.value; } };
});

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { deleteItem as deleteStoredItem } from '@/lib/drawer/drawerRepository';
import { exportDrawerItem } from '@/lib/drawer/exportDrawerItem';
import { exportStoredDrawer } from '@/lib/drawer/exportDrawerTree';
import { useDrawerFileImport } from '@/hooks/drawer/useDrawerFileImport';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { hashBytes } from '@/lib/assets/processImage';
import { APP_VERSION } from '@/lib/config';
import { base64Length } from './embeddedFileLimit';
import { openKeptFile } from './keptFileActions';
import { runKeptFileSweep } from './keptFileGarbageCollector';
import { bytesOf, envelope, oddFile, installRealBlobs } from './keptFileFixtures';

// -- Type Imports --
import type { ChangeEvent } from 'react';
import type { DrawerItem, KeptFileContent } from '@/lib/types/drawer';

/* Files this version cannot open, from the Drawer's import to every way they leave it again. */

const actions = () => useDrawerStore.getState().actions;
const translate = t as never;
let downloads: ReturnType<typeof installRealBlobs>;

const importFile = async (file: File, folderId: string | null = null) => {
   const calls = () => toast.success.mock.calls.length + toast.error.mock.calls.length;
   const before = calls();
   const { result } = renderHook(() => useDrawerFileImport(folderId));
   await act(() => result.current.handleFileSelected({ target: { files: [file] } } as unknown as ChangeEvent<HTMLInputElement>));
   await waitFor(() => expect(calls()).toBe(before + 1), { timeout: 4000 });
};
const keptItems = async () => (await db.items.where('type').equals('KEPT_FILE').toArray()) as unknown as (DrawerItem & { parentFolderId: string })[];
const hashOf = (item: DrawerItem) => (item.content as KeptFileContent).payloadHash;
const age = () => db.keptFiles.toCollection().modify({ createdAt: 1 });
const lastDownload = () => new File([downloads.at(-1)!.blob], downloads.at(-1)!.name);
const wipe = () => Promise.all(db.tables.map((table) => table.clear()));

beforeAll(() => { downloads = installRealBlobs(); });
afterAll(() => vi.unstubAllGlobals());
beforeEach(async () => {
   vi.clearAllMocks();
   vi.spyOn(console, 'error').mockImplementation(() => {});
   vi.spyOn(console, 'warn').mockImplementation(() => {});
   limit.value = 200_000_000;
   downloads.length = 0;
   await wipe();
});
afterEach(() => {
   cleanup();
   vi.restoreAllMocks();
});

describe('keeping a file', () => {
   it('gives back the very bytes and name that went in', async () => {
      const file = oddFile();
      await importFile(file);
      expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.fileKept');
      const [item] = await keptItems();
      const original = await bytesOf(file);
      expect(item).toMatchObject({ name: 'W\u00f6rld \u4e16', game: 'NEUTRAL', content: { sourceType: 'WORLD', sourceVersion: '9.0.0', byteSize: original.length, fileName: file.name } });

      await exportDrawerItem(item, translate);
      expect(downloads).toHaveLength(1);
      expect(downloads[0].name).toBe(file.name);
      expect(await bytesOf(downloads[0].blob)).toEqual(original);
      expect(await hashBytes(await downloads[0].blob.arrayBuffer())).toBe(await hashBytes(await file.arrayBuffer()));
   });

   it('does not read a newer file in full before keeping it', async () => {
      const parse = vi.spyOn(JSON, 'parse');
      await importFile(envelope({ fileType: 'NOTE', version: '99.0.0', content: { body: 'x'.repeat(50_000) } }));
      expect(await keptItems()).toHaveLength(1);
      expect(parse.mock.calls.every(([text]) => text.length < 1000)).toBe(true);
   });

   it('reads in full a file whose start settles nothing', async () => {
      await importFile(new File([JSON.stringify({ content: { id: 'x' }, version: '99.0.0', fileType: 'NOTE' })], 'Late.cotm'));
      expect((await keptItems())[0]).toMatchObject({ name: 'Late', content: { sourceType: 'NOTE', sourceVersion: '99.0.0' } });
   });

   it('files it in the open folder', async () => {
      const folderId = await actions().addFolder('Folder');
      await importFile(envelope({}), folderId);
      expect((await keptItems()).map(({ parentFolderId }) => parentFolderId)).toEqual([folderId]);
   });

   it('stores the same file once for two items', async () => {
      await importFile(oddFile());
      await importFile(oddFile('Again.cotm'));
      expect((await keptItems()).map(({ name }) => name).sort()).toEqual(['Again', 'W\u00f6rld \u4e16']);
      expect(await db.keptFiles.count()).toBe(1);
   });

   it.each([
      ['app settings of a newer version', () => envelope({ fileType: 'TAG_LIBRARY', version: '99.0.0' })],
      ['a file that breaks off', () => new File([envelope({}).slice(0, -5)], 'cut.cotm')],
      ['other JSON', () => new File(['{"name":"x","version":"99.0.0"}'], 'package.json')],
      ['an export without content', () => envelope({ content: undefined })],
      ['a backup', () => new File([JSON.stringify({ fileType: 'FULL_BACKUP', version: '99.0.0', indexeddb: {} })], 'b.json')],
      ['no JSON at all', () => new File([new Uint8Array([1, 2, 3])], 'x.cotm')],
   ])('refuses %s', async (_label, file) => {
      await importFile(file());
      expect(toast.success).not.toHaveBeenCalled();
      expect(await db.items.count()).toBe(0);
      expect(await db.keptFiles.count()).toBe(0);
   });

   it.each(['keptFiles', 'items'] as const)('leaves nothing when writing to %s fails', async (table) => {
      const fail = () => { throw new Error('disk full'); };
      db[table].hook('creating', fail);
      try {
         await importFile(oddFile());
      } finally {
         db[table].hook('creating').unsubscribe(fail);
      }
      expect(toast.error).toHaveBeenCalledWith('Notifications.drawer.fileNotKept');
      expect(await db.items.count()).toBe(0);
      expect(await db.keptFiles.count()).toBe(0);
   });
});

describe('a kept file that is missing', () => {
   it('says so when opened or exported, and downloads nothing', async () => {
      await importFile(oddFile());
      const [item] = await keptItems();
      await openKeptFile(item.id, translate);
      expect(toast).toHaveBeenLastCalledWith('Notifications.drawer.keptFileNotOpened');
      await db.keptFiles.clear();
      await openKeptFile(item.id, translate);
      expect(toast).toHaveBeenLastCalledWith('Notifications.drawer.keptFileMissing');
      toast.mockClear();
      await exportDrawerItem(item, translate);
      expect(toast).toHaveBeenLastCalledWith('Notifications.drawer.keptFileMissing');
      expect(downloads).toHaveLength(0);
   });
});

describe('cleanup and undo', () => {
   it('keeps a file an item uses, and deletes one nothing uses after the grace window', async () => {
      await importFile(oddFile());
      await age();
      expect((await runKeptFileSweep('manual')).deleted).toBe(0);
      const [item] = await keptItems();
      await deleteStoredItem(item.id);
      await db.keptFiles.toCollection().modify({ createdAt: Date.now() });
      expect((await runKeptFileSweep('manual')).deleted).toBe(0);
      await age();
      expect((await runKeptFileSweep('manual')).deleted).toBe(1);
      expect(await db.keptFiles.count()).toBe(0);
   });

   it.each(['item', 'folder'])('brings back a deleted %s with its file after a sweep', async (kind) => {
      const file = oddFile();
      const folderId = await actions().addFolder('Folder');
      await importFile(file, folderId);
      const [item] = await keptItems();
      await (kind === 'item' ? actions().deleteItem(item.id) : actions().deleteFolder(folderId));
      await age();
      expect((await runKeptFileSweep('manual')).deleted).toBe(1);

      await actions().undoDrawer();
      expect(await keptItems()).toHaveLength(1);
      expect(await bytesOf((await db.keptFiles.get(hashOf(item)))!.blob)).toEqual(await bytesOf(file));
      expect((await runKeptFileSweep('manual')).deleted).toBe(0);
   });

   it('imports again on redo after a sweep', async () => {
      await importFile(oddFile());
      await actions().undoDrawer();
      await age();
      await runKeptFileSweep('manual');
      expect(await db.keptFiles.count()).toBe(0);
      await actions().redoDrawer();
      expect(await db.keptFiles.get(hashOf((await keptItems())[0]))).toBeDefined();
   });
});

describe('exporting a folder and the whole Drawer', () => {
   const fill = async () => {
      const folderId = await actions().addFolder('Folder');
      await importFile(oddFile('Small.cotm', 'a'), folderId);
      await importFile(oddFile('Large.cotm', 'b'.repeat(5000)), folderId);
      return folderId;
   };

   it.each(['folder', 'drawer'])('carries the files of a %s and restores them elsewhere', async (kind) => {
      const folderId = await fill();
      const stored = new Map(await Promise.all((await db.keptFiles.toArray()).map(async ({ hash, blob }) => [hash, await bytesOf(blob)] as const)));
      toast.success.mockClear();
      await exportStoredDrawer(kind === 'folder' ? folderId : null, translate);
      expect(toast.success).toHaveBeenCalledExactlyOnceWith(kind === 'folder' ? 'Notifications.drawer.folderExported' : 'Notifications.drawer.exported');

      const file = lastDownload();
      await wipe();
      await importFile(file);
      expect((await keptItems()).map(({ name }) => name).sort()).toEqual(['Large', 'Small']);
      expect(await db.keptFiles.count()).toBe(2);
      for (const { hash, blob } of await db.keptFiles.toArray()) expect(await bytesOf(blob)).toEqual(stored.get(hash));
   });

   it('neither stores nor files a file whose bytes changed, and names it', async () => {
      await exportStoredDrawer(await fill(), translate);
      const exported = JSON.parse(await lastDownload().text());
      const small = exported.content.items.find(({ name }: DrawerItem) => name === 'Small').content.payloadHash;
      exported.keptFiles[small].base64 = btoa('tampered');
      await wipe();
      toast.success.mockClear();
      await importFile(new File([JSON.stringify(exported)], 'f.cotm'));
      expect((await keptItems()).map(({ name }) => name)).toEqual(['Large']);
      expect(await db.keptFiles.count()).toBe(1);
      expect(toast.success.mock.calls[0][0]).toContain('"names":"Small"');
   });

   it('leaves out and names what is over the limit', async () => {
      const folderId = await fill();
      const sizes = (await db.keptFiles.toArray()).map(({ byteSize }) => base64Length(byteSize)).sort((a, b) => a - b);
      limit.value = sizes[0];
      toast.success.mockClear();
      await exportStoredDrawer(folderId, translate);
      expect(toast.success.mock.calls[0][0]).toContain('"names":"Large"');
      const exported = JSON.parse(await lastDownload().text());
      expect(Object.keys(exported.keptFiles)).toHaveLength(1);
      expect(exported.content.items).toHaveLength(2);
   });

   it('names the maps and pdfs it leaves out: three, then a count', async () => {
      const folderId = await actions().addFolder('Folder');
      const inner = await actions().addFolder('Inner', folderId);
      const put = (name: string, type: string, parentFolderId: string, content: object) =>
         db.items.put({ id: name, name, type, parentFolderId, order: 0, game: 'NEUTRAL', createdAt: 0, updatedAt: 0, content } as never);
      await put('Atlas', 'MAP', folderId, { rootMapId: 'm' });
      await put('Elsewhere', 'MAP', 'root', { rootMapId: 'm' });
      await exportStoredDrawer(folderId, translate);
      expect(toast.success.mock.calls.at(-1)![0]).toBe('Notifications.drawer.folderExported Notifications.drawer.leftOut {"names":"Atlas"}');

      await put('Coast', 'MAP', inner, { rootMapId: 'm' });
      await put('Rules', 'PDF', inner, { id: 'p', title: 'Rules', assetHash: 'h', coverAssetHash: null, pageCount: 1 });
      await put('Waiting', 'PDF', inner, { id: 'p', title: 'Waiting', assetHash: null, coverAssetHash: null, pageCount: 1 });
      await exportStoredDrawer(null, translate);
      const message = toast.success.mock.calls.at(-1)![0] as string;
      expect(message).toContain('Notifications.drawer.leftOutMore');
      expect(message).toContain('\\"count\\":1');
      expect(message).not.toContain('Waiting');
      expect(toast.error).not.toHaveBeenCalled();
   });

   it('keeps whole a folder holding an unknown type', async () => {
      const file = envelope({ fileType: 'FOLDER', version: APP_VERSION, content: { id: 'f', name: 'F', folders: [], items: [{ id: 'n', type: 'NOTE', content: { id: 'n', title: '', body: '' } }, { id: 'c', type: 'CLOCK', content: {} }] } }, 'Folder.cotm');
      await importFile(file);
      expect(await db.folders.count()).toBe(0);
      expect((await db.items.toArray()).map(({ type }) => type)).toEqual(['KEPT_FILE']);
      expect(await bytesOf((await db.keptFiles.toArray())[0].blob)).toEqual(await bytesOf(file));
   });
});
