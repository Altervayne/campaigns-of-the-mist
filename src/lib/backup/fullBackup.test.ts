// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';
import { inc, major, minor } from 'semver';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { hashBytes } from '@/lib/assets/processImage';
import { APP_VERSION } from '@/lib/config';
import { isPlaceholderPdf } from '@/lib/pdf/pdfPlaceholder';
import {
   applyFullBackup,
   assertBlobTablesHandled,
   buildFullBackup,
   parseFullBackup,
   NewerBackupError,
   BACKUP_LOCAL_STORAGE_KEYS,
   BASE64_BLOB_TABLES,
   BLOB_BEARING_TABLES,
   EXCLUDED_BLOB_TABLES,
   FULL_BACKUP_FILE_TYPE,
} from './fullBackup';

// -- Type Imports --
import type { AssetRecord } from '@/lib/assets/assetRecords';
import type { DrawerFolderRecord, DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { CharacterRecord } from '@/lib/character/characterRecords';
import type { BoardRecord, BoardItemRecord } from '@/lib/board/boardRecords';
import type { NoteRecord } from '@/lib/notes/noteRecords';
import type { MapAssetRecord } from '@/lib/maps/mapAssetRecords';
import type { MapTileRecord } from '@/lib/maps/mapTileRecords';
import type { MapNode, MapTileset } from '@/lib/types/map';
import type { PdfAssetRecord } from '@/lib/pdf/pdfAssetRecords';
import type { PdfRecord } from '@/lib/pdf/pdfRecords';

/*
 * Round-trip integration test for the full backup/restore, against fake-indexeddb + jsdom localStorage.
 * Seeds a fixture across all seven backed-up stores (including an asset Blob) plus the durable localStorage
 * keys, exports to a file string, wipes everything, and restores from the parsed file - asserting the
 * restored dataset is byte-identical: verbatim ids, asset bytes + hash surviving the base64 round-trip, and
 * the localStorage values back in place. It NEVER touches the app's live database (the singleton here is a
 * fresh in-memory store). The env is Node (working Blob), so an in-memory localStorage shim stands in.
 */

/** Installs a Map-backed localStorage on the global scope (Node has none). */
function installLocalStorageShim(): void {
   const store = new Map<string, string>();
   (globalThis as unknown as { localStorage: Storage }).localStorage = {
      get length() { return store.size; },
      clear: () => store.clear(),
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      removeItem: (key: string) => void store.delete(key),
      setItem: (key: string, value: string) => void store.set(key, String(value)),
   };
}

// The raw bytes of the seeded asset; its hash is computed so the rehydrate re-hash check passes cleanly.
const ASSET_BYTES = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

/** Seeds one row in every non-meta store (plus a meta row, to prove meta is excluded), returning the asset hash. */
async function seedFixture(): Promise<{ assetHash: string }> {
   const folder: DrawerFolderRecord = { id: 'folder-1', name: 'Heroes', parentFolderId: 'root', order: 0 };
   const item: DrawerItemRecord = {
      id: 'item-1', name: 'Aria', parentFolderId: 'folder-1', order: 0,
      game: 'LEGENDS', type: 'FULL_CHARACTER_SHEET', createdAt: 111, updatedAt: 222,
      content: { id: 'char-1', name: 'Aria', game: 'LEGENDS', cards: [], version: 1 } as unknown as DrawerItemRecord['content'],
   };
   const character: CharacterRecord = {
      id: 'char-1', name: 'Aria', game: 'LEGENDS', updatedAt: 222, drawerItemId: 'item-1', schemaVersion: 1,
      character: { id: 'char-1', name: 'Aria', game: 'LEGENDS', cards: [] } as unknown as CharacterRecord['character'],
   };
   const board: BoardRecord = {
      id: 'board-1', name: 'The Map', updatedAt: 333, viewport: { x: 0, y: 0, zoom: 1 },
      drawerItemId: null, nextLayerSeq: 1, schemaVersion: 1,
   };
   const boardItem: BoardItemRecord = {
      id: 'bitem-1', boardId: 'board-1', kind: 'post-it', x: 0, y: 0, width: 100, height: 100, z: 0,
      content: { kind: 'post-it', mode: 'copy', data: { id: 'n1', text: 'hi' } } as unknown as BoardItemRecord['content'],
   };
   const note: NoteRecord = { id: 'note-1', title: 'Session 1', body: '# Notes', updatedAt: 444, drawerItemId: null, schemaVersion: 1 };

   const assetHash = await hashBytes(ASSET_BYTES.buffer.slice(0));
   const asset: AssetRecord = {
      hash: assetHash, blob: new Blob([ASSET_BYTES], { type: 'image/webp' }), mimeType: 'image/webp',
      width: 2, height: 5, byteSize: ASSET_BYTES.length, createdAt: 555,
   };

   await drawerDatabase.folders.add(folder);
   await drawerDatabase.items.add(item);
   await drawerDatabase.characters.add(character);
   await drawerDatabase.boards.add(board);
   await drawerDatabase.boardItems.add(boardItem);
   await drawerDatabase.notes.add(note);
   await drawerDatabase.assets.add(asset);
   await drawerDatabase.meta.put({ key: 'schemaVersion', value: 6 });

   return { assetHash };
}

/** Clears every store (incl. meta) and every backed-up localStorage key. */
async function wipeAll(): Promise<void> {
   for (const table of drawerDatabase.tables) await table.clear();
   for (const key of BACKUP_LOCAL_STORAGE_KEYS) localStorage.removeItem(key);
}

beforeEach(async () => {
   installLocalStorageShim();
   await wipeAll();
   for (const key of BACKUP_LOCAL_STORAGE_KEYS) {
      localStorage.setItem(key, JSON.stringify({ seeded: key }));
   }
});

describe('buildFullBackup', () => {
   it('captures every non-meta store with matching row counts, base64 assets, and the localStorage keys', async () => {
      const { assetHash } = await seedFixture();

      const backup = await buildFullBackup();

      expect(backup.fileType).toBe(FULL_BACKUP_FILE_TYPE);
      expect(backup.app).toBe('campaigns-of-the-mist');
      expect(backup.version).toBe(APP_VERSION);
      expect(backup.databaseVersion).toBe(drawerDatabase.verno);
      expect(typeof backup.createdAt).toBe('string');

      // Every backed-up store present with a count equal to the live table count; meta and the excluded
      // blob stores (mapTiles/pdfAssets) are absent from the envelope.
      for (const table of drawerDatabase.tables) {
         if (table.name === 'meta' || EXCLUDED_BLOB_TABLES.includes(table.name)) {
            expect(backup.indexeddb).not.toHaveProperty(table.name);
            continue;
         }
         expect(backup.indexeddb[table.name]).toHaveLength(await table.count());
      }

      // The asset carries non-empty base64 keyed by its verbatim hash.
      const assetRows = backup.indexeddb.assets as { hash: string; base64: string }[];
      expect(assetRows).toHaveLength(1);
      expect(assetRows[0].hash).toBe(assetHash);
      expect(assetRows[0].base64.length).toBeGreaterThan(0);

      // The four durable localStorage keys captured verbatim; nothing else.
      expect(Object.keys(backup.localStorage).sort()).toEqual([...BACKUP_LOCAL_STORAGE_KEYS].sort());
      for (const key of BACKUP_LOCAL_STORAGE_KEYS) {
         expect(backup.localStorage[key]).toBe(localStorage.getItem(key));
      }
   });
});

describe('full backup round-trip', () => {
   it('restores every store verbatim, asset bytes + hash intact, and the localStorage values', async () => {
      const { assetHash } = await seedFixture();
      const originalFolder = await drawerDatabase.folders.get('folder-1');
      const originalCharacter = await drawerDatabase.characters.get('char-1');
      const originalBoardItem = await drawerDatabase.boardItems.get('bitem-1');
      const originalLocalStorage = Object.fromEntries(
         BACKUP_LOCAL_STORAGE_KEYS.map((key) => [key, localStorage.getItem(key)]),
      );

      // Export to a file string, then wipe everything and scramble localStorage - a fresh-device state.
      const fileText = JSON.stringify(await buildFullBackup());
      await wipeAll();
      for (const key of BACKUP_LOCAL_STORAGE_KEYS) localStorage.setItem(key, 'scrambled');

      await applyFullBackup(parseFullBackup(fileText));

      // Verbatim ids and record contents across every store.
      expect(await drawerDatabase.folders.get('folder-1')).toEqual(originalFolder);
      expect(await drawerDatabase.items.get('item-1')).toMatchObject({ id: 'item-1', parentFolderId: 'folder-1' });
      expect(await drawerDatabase.characters.get('char-1')).toEqual(originalCharacter);
      expect(await drawerDatabase.boards.get('board-1')).toMatchObject({ id: 'board-1', name: 'The Map' });
      expect(await drawerDatabase.boardItems.get('bitem-1')).toEqual(originalBoardItem);
      expect(await drawerDatabase.notes.get('note-1')).toMatchObject({ id: 'note-1', title: 'Session 1' });

      // The asset survives the base64 round-trip: same key, same bytes, and its bytes still hash to the key.
      const restoredAsset = await drawerDatabase.assets.get(assetHash);
      expect(restoredAsset).toBeDefined();
      const restoredBytes = new Uint8Array(await restoredAsset!.blob.arrayBuffer());
      expect(Array.from(restoredBytes)).toEqual(Array.from(ASSET_BYTES));
      expect(await hashBytes(restoredBytes.buffer.slice(0))).toBe(assetHash);

      // The durable localStorage keys are back to their pre-wipe values.
      for (const key of BACKUP_LOCAL_STORAGE_KEYS) {
         expect(localStorage.getItem(key)).toBe(originalLocalStorage[key]);
      }
   });
});

// Distinct byte fixtures, one per blob store, so a round-trip can assert each survives (or is excluded).
const MAP_IMAGE_BYTES = new Uint8Array([11, 22, 33, 44, 55]);
const BOARD_IMAGE_BYTES = new Uint8Array([60, 61, 62, 63]);
const NOTE_IMAGE_BYTES = new Uint8Array([70, 71, 72]);
const PDF_BYTES = new Uint8Array([37, 80, 68, 70, 45]); // "%PDF-"

/** Recursively collects every value found under a property literally named `blob` (a serialized Blob is `{}`). */
function collectBlobProps(value: unknown, found: unknown[] = []): unknown[] {
   if (Array.isArray(value)) {
      for (const entry of value) collectBlobProps(entry, found);
   } else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
         if (key === 'blob') found.push(child);
         collectBlobProps(child, found);
      }
   }
   return found;
}

/**
 * Seeds the blob-bearing stores with real bytes: a tiled map (mapAssets source + a `ready` tileset node), a
 * board image and a note image (both in `assets`), and a PDF (pdfAssets + a pdfDocs row). Plus a stray
 * mapTiles row, to prove tiles are neither exported nor carried back. Returns the hashes for later lookup.
 */
async function seedBlobStores(): Promise<{ mapHash: string; boardImageHash: string; noteImageHash: string; pdfHash: string }> {
   const mapHash = await hashBytes(MAP_IMAGE_BYTES.buffer.slice(0));
   const boardImageHash = await hashBytes(BOARD_IMAGE_BYTES.buffer.slice(0));
   const noteImageHash = await hashBytes(NOTE_IMAGE_BYTES.buffer.slice(0));
   const pdfHash = await hashBytes(PDF_BYTES.buffer.slice(0));

   const mapAsset: MapAssetRecord = {
      hash: mapHash, blob: new Blob([MAP_IMAGE_BYTES], { type: 'image/webp' }),
      mime: 'image/webp', width: 9000, height: 6000, byteSize: MAP_IMAGE_BYTES.length, createdAt: 1000,
   };
   const tileset: MapTileset = { tileSize: 2048, cols: 5, rows: 3, overview: { width: 4096, height: 2731 }, status: 'ready' };
   const mapNode = {
      id: 'map-1', parentMapId: null, name: 'Worldmap', imageAssetHash: mapHash,
      dims: { width: 9000, height: 6000 }, tileset, viewport: null, order: 0,
   } as unknown as MapNode;
   const mapTile: MapTileRecord = {
      key: `${mapHash}/ov`, sourceHash: mapHash, blob: new Blob([new Uint8Array([9, 9, 9])], { type: 'image/webp' }),
      byteSize: 3, createdAt: 1000,
   };

   const boardImage: AssetRecord = {
      hash: boardImageHash, blob: new Blob([BOARD_IMAGE_BYTES], { type: 'image/webp' }), mimeType: 'image/webp',
      width: 4, height: 1, byteSize: BOARD_IMAGE_BYTES.length, createdAt: 2000,
   };
   const noteImage: AssetRecord = {
      hash: noteImageHash, blob: new Blob([NOTE_IMAGE_BYTES], { type: 'image/webp' }), mimeType: 'image/webp',
      width: 3, height: 1, byteSize: NOTE_IMAGE_BYTES.length, createdAt: 2001,
   };
   const board: BoardRecord = {
      id: 'board-b', name: 'Tabletop', updatedAt: 3000, viewport: { x: 0, y: 0, zoom: 1 },
      drawerItemId: null, nextLayerSeq: 1, schemaVersion: 1,
   };
   const imageCard: BoardItemRecord = {
      id: 'bimg-1', boardId: 'board-b', kind: 'image', x: 0, y: 0, width: 50, height: 50, z: 0,
      content: { kind: 'image', assetId: boardImageHash } as unknown as BoardItemRecord['content'],
   };
   const note: NoteRecord = {
      id: 'note-img', title: 'Lore', body: `![cover](cotm://asset/${noteImageHash})`,
      updatedAt: 4000, drawerItemId: null, schemaVersion: 1,
   };

   const pdfAsset: PdfAssetRecord = {
      hash: pdfHash, blob: new Blob([PDF_BYTES], { type: 'application/pdf' }),
      mimeType: 'application/pdf', byteSize: PDF_BYTES.length, createdAt: 5000,
   };
   const pdfDoc: PdfRecord = {
      id: 'pdf-1', title: 'Rulebook', assetHash: pdfHash, coverAssetHash: null,
      pageCount: 12, updatedAt: 5001, schemaVersion: 1,
   };

   await drawerDatabase.mapAssets.add(mapAsset);
   await drawerDatabase.maps.add(mapNode);
   await drawerDatabase.mapTiles.add(mapTile);
   await drawerDatabase.assets.add(boardImage);
   await drawerDatabase.assets.add(noteImage);
   await drawerDatabase.boards.add(board);
   await drawerDatabase.boardItems.add(imageCard);
   await drawerDatabase.notes.add(note);
   await drawerDatabase.pdfAssets.add(pdfAsset);
   await drawerDatabase.pdfDocs.add(pdfDoc);

   return { mapHash, boardImageHash, noteImageHash, pdfHash };
}

describe('full backup blob stores', () => {
   it('accounts for every blob store: assertBlobTablesHandled passes and the sets cover them', () => {
      expect(() => assertBlobTablesHandled()).not.toThrow();
      for (const name of BLOB_BEARING_TABLES) {
         expect(BASE64_BLOB_TABLES.includes(name) || EXCLUDED_BLOB_TABLES.includes(name)).toBe(true);
      }
      // Every store the live schema declares with a native `Blob` column must be a known blob store, so a
      // future blob store can't be added without a base64/excluded decision here.
      expect([...BLOB_BEARING_TABLES].sort()).toEqual(['assets', 'keptFiles', 'mapAssets', 'mapTiles', 'pdfAssets'].sort());
   });

   it('never serializes a raw Blob: the envelope carries no `blob` property anywhere', async () => {
      await seedBlobStores();
      const backup = await buildFullBackup();
      const serialized = JSON.parse(JSON.stringify(backup));

      // A Blob under JSON.stringify becomes `{}`; after the fix no store carries a raw `blob` at all.
      expect(collectBlobProps(serialized)).toEqual([]);
      // The derived/large blob stores are excluded outright.
      expect(serialized.indexeddb).not.toHaveProperty('mapTiles');
      expect(serialized.indexeddb).not.toHaveProperty('pdfAssets');
      // The base64 stores carry their bytes as non-empty base64.
      expect((serialized.indexeddb.mapAssets as { base64: string }[])[0].base64.length).toBeGreaterThan(0);
      expect((serialized.indexeddb.assets as { base64: string }[]).every((row) => row.base64.length > 0)).toBe(true);
   });

   it('round-trips map/board/note images with real bytes, resets tilesets, and degrades PDFs to placeholders', async () => {
      const { mapHash, boardImageHash, noteImageHash, pdfHash } = await seedBlobStores();

      // Force the real blob-drop path: stringify -> parse -> parseFullBackup, exactly like a written file.
      const fileText = JSON.stringify(await buildFullBackup());
      await wipeAll();
      await applyFullBackup(parseFullBackup(fileText));

      // The map source image survives in `mapAssets` with the SAME bytes (not `{}`, non-zero size).
      const restoredMapAsset = await drawerDatabase.mapAssets.get(mapHash);
      expect(restoredMapAsset).toBeDefined();
      expect(restoredMapAsset!.byteSize).toBe(MAP_IMAGE_BYTES.length);
      const mapBytes = new Uint8Array(await restoredMapAsset!.blob.arrayBuffer());
      expect(Array.from(mapBytes)).toEqual(Array.from(MAP_IMAGE_BYTES));

      // The board image and note image survive in `assets` under their original hashes, with real bytes,
      // so the boardItem's `assetId` and the note body's `cotm://asset/<hash>` still resolve.
      const restoredBoardImage = await drawerDatabase.assets.get(boardImageHash);
      const restoredNoteImage = await drawerDatabase.assets.get(noteImageHash);
      expect(restoredBoardImage).toBeDefined();
      expect(restoredNoteImage).toBeDefined();
      expect(Array.from(new Uint8Array(await restoredBoardImage!.blob.arrayBuffer()))).toEqual(Array.from(BOARD_IMAGE_BYTES));
      expect(Array.from(new Uint8Array(await restoredNoteImage!.blob.arrayBuffer()))).toEqual(Array.from(NOTE_IMAGE_BYTES));
      const restoredCard = await drawerDatabase.boardItems.get('bimg-1');
      expect((restoredCard!.content as unknown as { assetId: string }).assetId).toBe(boardImageHash);
      expect((await drawerDatabase.notes.get('note-img'))!.body).toContain(noteImageHash);

      // The oversized node's tileset is reset to `pending`, so tiles regenerate from the restored source on open.
      const restoredMap = await drawerDatabase.maps.get('map-1');
      expect(restoredMap!.tileset?.status).toBe('pending');
      // Tiles are not carried back: the store is empty after a restore.
      expect(await drawerDatabase.mapTiles.count()).toBe(0);

      // The PDF degrades to a byteless placeholder (needs-file), and its bytes were never archived.
      const restoredPdf = await drawerDatabase.pdfDocs.get('pdf-1');
      expect(restoredPdf).toBeDefined();
      expect(restoredPdf!.assetHash).toBeNull();
      expect(isPlaceholderPdf(restoredPdf!)).toBe(true);
      expect(await drawerDatabase.pdfAssets.get(pdfHash)).toBeUndefined();
      expect(await drawerDatabase.pdfAssets.count()).toBe(0);
   });

   it('keeps the pdf files on this device, and the pdfs of the backup that use them', async () => {
      const { pdfHash } = await seedBlobStores();
      const savedPdf = (id: string, assetHash: string): DrawerItemRecord => ({
         id, name: id, parentFolderId: 'root', order: 0, game: 'NEUTRAL', type: 'PDF', createdAt: 1, updatedAt: 1,
         content: { id: `doc-${id}`, title: id, assetHash, coverAssetHash: null, pageCount: 1 },
      });
      await drawerDatabase.items.bulkAdd([savedPdf('here', pdfHash), savedPdf('elsewhere', 'f'.repeat(64))]);
      const fileText = JSON.stringify(await buildFullBackup());

      await applyFullBackup(parseFullBackup(fileText));

      const asset = await drawerDatabase.pdfAssets.get(pdfHash);
      expect(Array.from(new Uint8Array(await asset!.blob.arrayBuffer()))).toEqual(Array.from(PDF_BYTES));
      expect((await drawerDatabase.pdfDocs.get('pdf-1'))!.assetHash).toBe(pdfHash);
      expect((await drawerDatabase.items.get('here'))!.content).toMatchObject({ assetHash: pdfHash });
      expect((await drawerDatabase.items.get('elsewhere'))!.content).toMatchObject({ assetHash: null, title: 'elsewhere' });
   });

   it('asks for the file of a saved pdf on a device that does not have it', async () => {
      const { pdfHash } = await seedBlobStores();
      await drawerDatabase.items.add({
         id: 'saved', name: 'Rulebook', parentFolderId: 'root', order: 0, game: 'NEUTRAL', type: 'PDF', createdAt: 1, updatedAt: 1,
         content: { id: 'pdf-1', title: 'Rulebook', assetHash: pdfHash, coverAssetHash: null, pageCount: 12 },
      });
      const fileText = JSON.stringify(await buildFullBackup());
      await wipeAll();
      await applyFullBackup(parseFullBackup(fileText));
      expect((await drawerDatabase.items.get('saved'))!.content).toMatchObject({ assetHash: null, pageCount: 12 });
   });

   it('tolerates an old backup whose map/pdf blob rows are corrupt `{}` (no throw, map simply has no image)', async () => {
      // An old file: mapAssets/mapTiles/pdfAssets as RAW rows with empty-object blobs, plus a referencing map.
      const tileset: MapTileset = { tileSize: 2048, cols: 5, rows: 3, overview: { width: 4096, height: 2731 }, status: 'ready' };
      const legacy = parseFullBackup(JSON.stringify({
         fileType: FULL_BACKUP_FILE_TYPE,
         app: 'campaigns-of-the-mist',
         version: '2.0.0',
         createdAt: new Date().toISOString(),
         indexeddb: {
            maps: [{ id: 'map-old', parentMapId: null, name: 'Old', imageAssetHash: 'deadbeef', dims: { width: 9000, height: 6000 }, tileset, viewport: null, order: 0 }],
            mapAssets: [{ hash: 'deadbeef', blob: {}, mime: 'image/webp', width: 9000, height: 6000, byteSize: 0, createdAt: 1 }],
            mapTiles: [{ key: 'deadbeef/ov', sourceHash: 'deadbeef', blob: {}, byteSize: 0, createdAt: 1 }],
            pdfAssets: [{ hash: 'cafef00d', blob: {}, mimeType: 'application/pdf', byteSize: 0, createdAt: 1 }],
            pdfDocs: [{ id: 'pdf-old', title: 'Old', assetHash: 'cafef00d', coverAssetHash: null, pageCount: 1, updatedAt: 1, schemaVersion: 1 }],
         },
         localStorage: {},
      }));

      await wipeAll();
      await expect(applyFullBackup(legacy)).resolves.toBeUndefined();

      // The corrupt empty-blob rows are dropped rather than stored: the map has no image, the PDF is a placeholder.
      expect(await drawerDatabase.mapAssets.count()).toBe(0);
      expect(await drawerDatabase.mapTiles.count()).toBe(0);
      expect(await drawerDatabase.pdfAssets.count()).toBe(0);
      expect((await drawerDatabase.maps.get('map-old'))!.tileset?.status).toBe('pending');
      const oldPdf = await drawerDatabase.pdfDocs.get('pdf-old');
      expect(isPlaceholderPdf(oldPdf!)).toBe(true);
   });
});

describe('a backup from a newer database', () => {
   const parseWith = async (change: object) => parseFullBackup(JSON.stringify({ ...(await buildFullBackup()), ...change }));

   it('is refused with the rows untouched', async () => {
      await seedFixture();
      const { indexeddb } = await buildFullBackup();

      await expect(parseWith({ databaseVersion: drawerDatabase.verno + 1 })).rejects.toThrow(NewerBackupError);
      await expect(parseWith({ databaseVersion: undefined, version: inc(APP_VERSION, 'minor') })).rejects.toThrow(NewerBackupError);
      await expect(parseWith({ indexeddb: { ...indexeddb, containers: [] } })).rejects.toThrow(NewerBackupError);

      expect((await buildFullBackup()).indexeddb).toEqual(indexeddb);
   });

   it('is not confused with an older backup, or a newer app on the same database', async () => {
      await expect(parseWith({ databaseVersion: undefined, version: '2.0.0', indexeddb: { folders: [], items: [] } })).resolves.toBeTruthy();
      await expect(parseWith({ databaseVersion: undefined })).resolves.toBeTruthy();
      await expect(parseWith({ databaseVersion: undefined, version: `${major(APP_VERSION)}.${minor(APP_VERSION)}.99` })).resolves.toBeTruthy();
      await expect(parseWith({ version: '99.0.0' })).resolves.toBeTruthy();
   });
});
