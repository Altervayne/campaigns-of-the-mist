// -- Library Imports --
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { isPeriodicSweepWarranted, runSweep } from '@/lib/assets/assetGarbageCollector';
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { isPeriodicKeptFileSweepWarranted, runKeptFileSweep } from '@/lib/keptFiles/keptFileGarbageCollector';
import { isPeriodicMapSweepWarranted, runMapSweep } from '@/lib/maps/mapGarbageCollector';
import { isPeriodicMapTileSweepWarranted, runMapTileSweep } from '@/lib/maps/mapTileGarbageCollector';
import { isPeriodicPdfSweepWarranted, runPdfSweep } from '@/lib/pdf/pdfGarbageCollector';
import { emptyStoredReferences } from './classifyStoredContent';
import { findCleanupHold, readCleanupHold } from './cleanupHold';
import { KNOWN_BOARD_CONTENTS, KNOWN_DRAWER_CONTENTS } from './storedContentFixtures';

/* The five sweeps over content that cannot be read: together they delete nothing, or keep what it names. */

const SWEEPS = [
   { store: 'assets', row: 'assetsLastSwept', run: runSweep, isWarranted: isPeriodicSweepWarranted },
   { store: 'pdfAssets', row: 'pdfAssetsLastSwept', run: runPdfSweep, isWarranted: isPeriodicPdfSweepWarranted },
   { store: 'keptFiles', row: 'keptFilesLastSwept', run: runKeptFileSweep, isWarranted: isPeriodicKeptFileSweepWarranted },
   { store: 'mapAssets', row: 'mapAssetsLastSwept', run: runMapSweep, isWarranted: isPeriodicMapSweepWarranted },
   { store: 'mapTiles', row: 'mapTilesLastSwept', run: runMapTileSweep, isWarranted: isPeriodicMapTileSweepWarranted },
] as const;
const keys = async () => Object.fromEntries(await Promise.all(SWEEPS.map(async ({ store }) => [store, await db[store].toCollection().primaryKeys()])));
const inEveryStore = (hashes: string[]) => Object.fromEntries(SWEEPS.map(({ store }) => [store, hashes]));

/** Puts a file named `hash` in every store, long before the grace window. */
async function storeFile(hash: string) {
   const file = { hash, blob: new NodeBlob(['bytes']) as unknown as Blob, byteSize: 5, createdAt: 1 };
   await db.assets.put({ ...file, mimeType: 'image/webp', width: 1, height: 1 });
   await db.pdfAssets.put({ ...file, mimeType: 'application/pdf' });
   await db.keptFiles.put(file);
   await db.mapAssets.put({ ...file, mime: 'image/webp', width: 1, height: 1 });
   await db.mapTiles.put({ key: hash, sourceHash: hash, blob: file.blob, byteSize: 5, createdAt: 1 });
}
const putItem = (id: string, type: string, content: unknown) =>
   db.items.put({ id, parentFolderId: 'root', order: 0, game: 'NEUTRAL', type, name: `Item ${id}`, createdAt: 0, updatedAt: 0, content } as never);
const putBoardItem = (id: string, content: unknown) =>
   db.boardItems.put({ id, boardId: 'b1', kind: (content as { kind: string }).kind, x: 0, y: 0, width: 1, height: 1, z: 0, content } as never);
const savedBoard = (content: unknown) => ({ id: 'b2', name: 'Saved', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1, items: [{ id: 'x', kind: (content as { kind: string }).kind, content }] });
const setUsage = (usage: number) => vi.stubGlobal('navigator', { storage: { estimate: async () => ({ usage }) } });

beforeEach(async () => {
   await Promise.all(db.tables.map((table) => table.clear()));
   await db.boards.put({ id: 'b1', name: 'Heist', updatedAt: 1, viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1, schemaVersion: 1 });
   for (const hash of ['named', 'orphan']) await storeFile(hash);
});
afterEach(() => vi.unstubAllGlobals());

const DRAWER_CLOCK = { id: 'x', hands: 2 };
const BOARD_CLOCK = { kind: 'clock', hands: 2 };

describe.each<[string, string, (refs: object) => Promise<unknown>]>([
   ['an unknown drawer item', 'Item d1', (refs) => putItem('d1', 'CLOCK', { ...DRAWER_CLOCK, ...refs })],
   ['a damaged drawer item', 'Item d1', (refs) => putItem('d1', 'NOTE', { id: 'x', title: '', ...refs })],
   ['an unknown item on a board', 'Heist', (refs) => putBoardItem('x', { ...BOARD_CLOCK, ...refs })],
   ['a damaged item on a board', 'Heist', (refs) => putBoardItem('x', { kind: 'portal', ...refs })],
   ['an unknown copy on a board', 'Heist', (refs) => putBoardItem('x', { kind: 'card', mode: 'copy', data: { cardType: 'CLOCK', ...refs } })],
   ['an unknown item in a saved board', 'Item d1', (refs) => putItem('d1', 'FULL_BOARD', savedBoard({ ...BOARD_CLOCK, ...refs }))],
   ['a damaged item in a saved board', 'Item d1', (refs) => putItem('d1', 'FULL_BOARD', savedBoard({ kind: 'image', ...refs }))],
])('%s', (_label, name, put) => {
   it.each(SWEEPS)('without its files named, holds the sweep of $store', async ({ row, run }) => {
      await put({});
      const held = { count: 1, names: [name], others: 0 };

      expect(await run('manual')).toEqual({ deleted: 0, reclaimedBytes: 0, held });

      expect(await keys()).toEqual(inEveryStore(['named', 'orphan']));
      expect((await db.meta.get(row))!.value).toMatchObject({ reason: 'manual', held });
      expect(await readCleanupHold()).toEqual(held);
   });

   it('with its files named, keeps them in every store and lets the rest go', async () => {
      await put({ assetRefs: ['named'] });
      for (const { run } of SWEEPS) expect(await run('manual')).toEqual({ deleted: 1, reclaimedBytes: 5 });
      expect(await keys()).toEqual(inEveryStore(['named']));
      expect(await readCleanupHold()).toBeNull();
   });
});

it.each([
   ['character', () => db.characters.put({ id: 'c', name: 'Ada', game: 'LEGENDS', updatedAt: 1, drawerItemId: null, schemaVersion: 1, character: { id: 'c', cards: [{}] } } as never)],
   ['note', () => db.notes.put({ id: 'n', title: 'Ada', updatedAt: 1, schemaVersion: 1 } as never)],
   ['pdf', () => db.pdfDocs.put({ id: 'p', title: 'Ada', updatedAt: 1, schemaVersion: 1 } as never)],
])('is held by an open %s that is damaged', async (_label, put) => {
   await put();
   expect((await runSweep('manual')).held).toEqual({ count: 1, names: ['Ada'], others: 0 });
});

it('never holds over every known kind, and deletes exactly what none of them uses', async () => {
   const contents = [...KNOWN_DRAWER_CONTENTS, ...KNOWN_BOARD_CONTENTS];
   const images = [...new Set(contents.flatMap((entry) => entry.images ?? []))].sort();
   const pdfFiles = [...new Set(contents.flatMap((entry) => entry.pdfFiles ?? []))].sort();
   const keptFiles = [...new Set(contents.flatMap((entry) => entry.keptFiles ?? []))].sort();
   for (const hash of [...images, ...pdfFiles, ...keptFiles, 'image-m']) await storeFile(hash);
   await db.maps.put({ id: 'm', name: 'Atlas', parentMapId: null, order: 0, imageAssetHash: 'image-m', dims: null, viewport: null, createdAt: 1, updatedAt: 1 });
   await Promise.all(KNOWN_DRAWER_CONTENTS.map(({ type, content }, index) => putItem(`d${index}`, type, content)));
   await Promise.all(KNOWN_BOARD_CONTENTS.map(({ content }, index) => putBoardItem(`i${index}`, content)));

   for (const { run } of SWEEPS) expect((await run('startup')).held).toBeUndefined();

   expect(await keys()).toEqual({ assets: images, pdfAssets: pdfFiles, keptFiles, mapAssets: ['image-m'], mapTiles: ['image-m'] });
});

describe.each(SWEEPS)('the periodic gate of $store', ({ row, run, isWarranted }) => {
   it('stays shut after a held sweep, even over the cap, until a file is added', async () => {
      setUsage(1024 ** 3);
      await putItem('d1', 'CLOCK', DRAWER_CLOCK);
      expect(await isWarranted()).toBe(true);
      await run('periodic');
      expect(await isWarranted()).toBe(false);
      await storeFile('newcomer');
      expect(await isWarranted()).toBe(true);
   });

   it('opens again over the cap once a sweep is not held', async () => {
      setUsage(1024 ** 3);
      await putItem('d1', 'CLOCK', DRAWER_CLOCK);
      await run('periodic');
      await db.items.clear();
      expect((await run('manual')).deleted).toBe(2);
      expect((await db.meta.get(row))!.value).not.toHaveProperty('held');
      expect(await isWarranted()).toBe(true);
   });

   it('reads a row written before holds existed', async () => {
      setUsage(1024);
      await db.meta.put({ key: row, value: { at: 1, assetCount: 2, tileCount: 2, reason: 'startup' } });
      expect(await isWarranted()).toBe(false);
      setUsage(1024 ** 3);
      expect(await isWarranted()).toBe(true);
      expect(await readCleanupHold()).toBeNull();
   });
});

describe('the hold', () => {
   it('is the one of the latest sweep', async () => {
      const held = { count: 1, names: ['A'], others: 0 };
      expect(await readCleanupHold()).toBeNull();
      await db.meta.put({ key: 'mapAssetsLastSwept', value: { at: 1, assetCount: 0, reason: 'startup', held } });
      expect(await readCleanupHold()).toEqual(held);
      await db.meta.put({ key: 'pdfAssetsLastSwept', value: { at: 2, assetCount: 0, reason: 'periodic' } });
      expect(await readCleanupHold()).toBeNull();
   });

   it('names three items, once each, and counts the rest', () => {
      const names = ['Heist', 'Heist', '', 'Clock', 'Ada', 'Bo', 'Cy'];
      const unreadable = new Map(names.map((name, index) => [`${index}`, name]));
      expect(findCleanupHold({ ...emptyStoredReferences(), unreadable })).toEqual({ count: 7, names: ['Heist', 'Clock', 'Ada'], others: 3 });
      expect(findCleanupHold(emptyStoredReferences())).toBeNull();
   });

   it('counts an item open and saved once', async () => {
      await db.boards.update('b1', { drawerItemId: 'd1' });
      await putBoardItem('x', BOARD_CLOCK);
      await putItem('d1', 'FULL_BOARD', savedBoard(BOARD_CLOCK));
      expect((await runSweep('manual')).held).toMatchObject({ count: 1 });
   });
});
