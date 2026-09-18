// -- Library Imports --
import { type Table } from 'dexie';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { MapRepositoryError } from './mapErrors';
import { isDemoId } from '@/lib/tutorial/demo/demoSentinels';
import { DEMO_MAP_IMAGE_URL } from '@/lib/tutorial/demo/demoMapImage';

// -- Type Imports --
import type { MapAssetRecord } from './mapAssetRecords';

/*
 * Framework-agnostic data-access layer for content-addressed map images. Pure persistence: no React,
 * no zustand, no toasts, no console. Lives in the same Dexie database as the drawer; nothing outside
 * this module touches `db.mapAssets`. Rows are keyed by `hash` (SHA-256 of the raw image bytes), so
 * stores are dedup-aware and identical bytes collapse to one row. Mirrors `pdfAssetRepository`, minus
 * the pdf-specific size reporting shape.
 */

/**
 * Runs `work` in a read/write transaction over `tables`. Any failure aborts the transaction (rolling
 * back every write) and is rethrown as a {@link MapRepositoryError} preserving the original cause.
 */
async function runWriteTransaction<T>(tables: Table[], work: () => Promise<T>): Promise<T> {
   try {
      return await db.transaction('rw', tables, work);
   } catch (error) {
      throw new MapRepositoryError(
         `Map write transaction failed: ${error instanceof Error ? error.message : 'unknown error'}`,
         { cause: error },
      );
   }
}

/**
 * Stores a map image's raw bytes, dedup-aware. If a row with the same `hash` already exists, returns
 * the hash WITHOUT rewriting (content-addressed: identical bytes are an identical row, and the
 * original `createdAt` is preserved). Otherwise inserts a fresh {@link MapAssetRecord} stamped with
 * `createdAt: Date.now()`.
 *
 * @returns The asset's `hash` (its primary key), existing or newly inserted.
 */
export function storeMapAsset(input: {
   hash: string;
   blob: Blob;
   mime: string;
   width: number;
   height: number;
   byteSize: number;
}): Promise<string> {
   // The demo map's image is a bundled asset served through `getMapBlob`, never stored: swallow the write.
   if (isDemoId(input.hash)) return Promise.resolve(input.hash);
   return runWriteTransaction([db.mapAssets], async () => {
      // Existence check on the primary key only - never loads the (potentially large) blob.
      const alreadyStored = await db.mapAssets.where('hash').equals(input.hash).count();
      if (alreadyStored > 0) return input.hash;

      const record: MapAssetRecord = {
         hash: input.hash,
         blob: input.blob,
         mime: input.mime,
         width: input.width,
         height: input.height,
         byteSize: input.byteSize,
         createdAt: Date.now(),
      };
      await db.mapAssets.add(record);
      return input.hash;
   });
}

/** Returns just the stored blob for `hash`, or `undefined` when no such asset exists. */
export async function getMapBlob(hash: string): Promise<Blob | undefined> {
   // The demo map's base texture short-circuits to the bundled image (mirrors the portrait seam), never Dexie.
   if (isDemoId(hash)) return (await fetch(DEMO_MAP_IMAGE_URL)).blob();
   const record = await db.mapAssets.get(hash);
   return record?.blob;
}

/** Returns the full stored record for `hash` (blob + metadata), or `undefined` when absent. */
export function getMapAsset(hash: string): Promise<MapAssetRecord | undefined> {
   if (isDemoId(hash)) return Promise.resolve(undefined); // the demo image is bundled, never an asset row
   return db.mapAssets.get(hash);
}

/**
 * Lists every asset's `hash` + `createdAt`, never the blobs - the GC's cheap "what exists" side. Reads
 * only the `createdAt` index and the primary keys it traverses, so no row body (and no blob) is
 * deserialized.
 */
export async function listMapAssetHashes(): Promise<{ hash: string; createdAt: number }[]> {
   const ordered = db.mapAssets.orderBy('createdAt');
   // Both reads traverse the same `createdAt` index in the same order, so element i of each lines up.
   const [hashes, createdAts] = await Promise.all([
      ordered.primaryKeys() as Promise<string[]>,
      ordered.keys() as Promise<number[]>,
   ]);
   return hashes.map((hash, index) => ({ hash, createdAt: createdAts[index] }));
}

/** Bulk-deletes assets by hash. Idempotent: hashes with no matching row are no-ops. Used only by the GC sweep. */
export function deleteMapAssets(hashes: string[]): Promise<void> {
   return runWriteTransaction([db.mapAssets], async () => {
      await db.mapAssets.bulkDelete(hashes);
   });
}

/** Sums the `byteSize` of the given assets, for reporting how much a sweep reclaimed. */
export async function getMapAssetByteSizes(hashes: string[]): Promise<number> {
   if (hashes.length === 0) return 0;
   const rows = await db.mapAssets.bulkGet(hashes);
   return rows.reduce((total, row) => total + (row?.byteSize ?? 0), 0);
}

/** Deletes all map asset rows (powers "Reset app"), mirroring `clearAllPdfAssets`. */
export function clearAllMapAssets(): Promise<void> {
   return runWriteTransaction([db.mapAssets], async () => {
      await db.mapAssets.clear();
   });
}

/** Bookkeeping written after each map sweep; gates the periodic check. Twin of `PdfAssetSweepRecord`. */
export interface MapAssetSweepRecord {
   /** Epoch ms the sweep ran. */
   at: number;
   /** Map asset count remaining after the sweep; the periodic gate compares the live count against this. */
   assetCount: number;
   /** What triggered the sweep, for debugging. */
   reason: 'startup' | 'manual' | 'periodic';
}

/** Reads the last map sweep bookkeeping from the `meta` store, or `undefined` if never swept. */
export async function readLastMapSweep(): Promise<MapAssetSweepRecord | undefined> {
   const row = await db.meta.get('mapAssetsLastSwept');
   return row?.value as MapAssetSweepRecord | undefined;
}

/** Records the outcome of a map sweep in the `meta` store, for the periodic pressure gate. */
export async function writeLastMapSweep(record: MapAssetSweepRecord): Promise<void> {
   await db.meta.put({ key: 'mapAssetsLastSwept', value: record });
}
