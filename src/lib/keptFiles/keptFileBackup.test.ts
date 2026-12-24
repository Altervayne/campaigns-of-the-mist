// @vitest-environment jsdom

// -- Library Imports --
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const { limit } = vi.hoisted(() => ({ limit: { value: 200_000_000 } }));
vi.mock('./embeddedFileLimit', async (original) => {
   const actual = await original<typeof import('./embeddedFileLimit')>();
   return { ...actual, get EMBEDDED_BASE64_LIMIT() { return limit.value; } };
});
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

// -- Local Imports --
import { applyFullBackup, exportFullBackup, parseFullBackup } from '@/lib/backup/fullBackup';
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { createItem } from '@/lib/drawer/drawerRepository';
import { base64Length } from './embeddedFileLimit';
import { hasKeptFile } from './keptFileRepository';
import { toKeptFile } from './readDrawerFile';
import { bytesOf, oddFile, installRealBlobs } from './keptFileFixtures';

/* The files kept as is in a full backup: their bytes are in it, unlike those of a pdf. */

const wipe = () => Promise.all(db.tables.map((table) => table.clear()));
let downloads: ReturnType<typeof installRealBlobs>;

const keep = async (file: File) => {
   const { content, file: bytes } = await toKeptFile(file, { sourceType: 'WORLD', sourceVersion: '9.0.0' });
   await createItem({ name: file.name, game: 'NEUTRAL', type: 'KEPT_FILE', content, parentFolderId: null, keptFiles: [bytes] });
   return bytes.hash;
};
const download = async () => {
   const leftOut = await exportFullBackup();
   return { leftOut, text: await downloads.at(-1)!.blob.text() };
};

beforeAll(() => { downloads = installRealBlobs(); });
afterAll(() => vi.unstubAllGlobals());
beforeEach(async () => {
   limit.value = 200_000_000;
   vi.spyOn(console, 'warn').mockImplementation(() => {});
   await wipe();
});
afterEach(() => vi.restoreAllMocks());

it('comes back byte for byte, safe from the next sweep', async () => {
   const file = oddFile();
   const hash = await keep(file);
   await db.keptFiles.put({ ...(await db.keptFiles.get(hash))!, createdAt: 1 });
   const { leftOut, text } = await download();
   expect(leftOut).toEqual([]);
   expect(text).not.toContain('"blob"');

   await wipe();
   const start = Date.now();
   await applyFullBackup(parseFullBackup(text));
   const row = (await db.keptFiles.get(hash))!;
   expect(await bytesOf(row.blob)).toEqual(await bytesOf(file));
   expect(row.createdAt).toBeGreaterThanOrEqual(start);
   expect(await db.items.count()).toBe(1);
});

it('names a file that does not fit, and its item comes back without it', async () => {
   const small = await keep(oddFile('Small.cotm', 'a'));
   const large = await keep(oddFile('Large.cotm', 'b'.repeat(5000)));
   limit.value = base64Length((await db.keptFiles.get(small))!.byteSize);
   const { leftOut, text } = await download();
   expect(leftOut).toEqual(['Large.cotm']);

   await applyFullBackup(parseFullBackup(text));
   expect(await db.items.count()).toBe(2);
   expect(await hasKeptFile(small)).toBe(true);
   expect(await hasKeptFile(large)).toBe(false);
});

it('counts the images toward the limit', async () => {
   const hash = await keep(oddFile());
   const image = { hash: 'i', blob: new Blob([new Uint8Array(300)]), mimeType: 'image/webp', width: 1, height: 1, byteSize: 300, createdAt: 1 };
   limit.value = base64Length((await db.keptFiles.get(hash))!.byteSize) + base64Length(300);
   await db.assets.put(image);
   expect((await download()).leftOut).toEqual([]);
   await db.mapAssets.put({ hash: 'm', blob: image.blob, mime: 'image/webp', width: 1, height: 1, byteSize: 300, createdAt: 1 });
   expect((await download()).leftOut).toHaveLength(1);
});

it('does not restore bytes that do not match their hash', async () => {
   const hash = await keep(oddFile());
   const backup = JSON.parse((await download()).text);
   backup.indexeddb.keptFiles[0].base64 = btoa('tampered');
   await applyFullBackup(parseFullBackup(JSON.stringify(backup)));
   expect(await hasKeptFile(hash)).toBe(false);
   expect(await db.items.count()).toBe(1);
});

it('restores a backup from before the store existed', async () => {
   await keep(oddFile());
   const backup = JSON.parse((await download()).text);
   delete backup.indexeddb.keptFiles;
   backup.databaseVersion = 14;
   backup.indexeddb.items = [{ ...backup.indexeddb.items[0], id: 'n', type: 'NOTE', name: 'Old', content: { id: 'n', title: 'Old', body: '' } }];
   await applyFullBackup(parseFullBackup(JSON.stringify(backup)));
   expect((await db.items.toArray()).map(({ name }) => name)).toEqual(['Old']);
   expect(await db.keptFiles.count()).toBe(0);
});
