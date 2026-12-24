// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { CleanupHold } from '@/lib/storedContent/cleanupHold';
import type { KeptFileContent } from '@/lib/types/drawer';
import type { KeptFileInput, KeptFileRecord } from './keptFileRecords';

/*
 * Data access for the files kept as is. Pure persistence: no React, no zustand, no toasts. A row is only ever
 * written together with the drawer items that use it, so `putKeptFiles` runs inside the caller's transaction.
 */

/**
 * Writes files inside the active transaction, which must cover `keptFiles`. A row already there holds the same
 * bytes and only gets a new `createdAt`, so a sweep already under way leaves it alone.
 */
export async function putKeptFiles(files: readonly KeptFileInput[]): Promise<void> {
   const createdAt = Date.now();
   await db.keptFiles.bulkPut(files.map(({ hash, blob, byteSize }) => ({ hash, blob, byteSize, createdAt })));
}

/** The file stored under `hash`, or `undefined` when it is missing. */
export function getKeptFile(hash: string): Promise<KeptFileRecord | undefined> {
   return db.keptFiles.get(hash);
}

/** Whether the file stored under `hash` is there, without loading it. */
export async function hasKeptFile(hash: string): Promise<boolean> {
   return (await db.keptFiles.where('hash').equals(hash).count()) > 0;
}

/** The hash of every file `records` use, each once. */
export function keptFileHashesOf(records: readonly Pick<DrawerItemRecord, 'type' | 'content'>[]): string[] {
   const kept = records.filter(({ type }) => type === 'KEPT_FILE');
   return [...new Set(kept.map(({ content }) => (content as KeptFileContent).payloadHash))];
}

/** The stored files `records` use, so a deletion can be undone after a sweep. */
export async function getKeptFilesOf(records: readonly DrawerItemRecord[]): Promise<KeptFileInput[]> {
   const hashes = keptFileHashesOf(records);
   if (hashes.length === 0) return [];
   return (await db.keptFiles.bulkGet(hashes)).filter((row) => row !== undefined);
}

/** Every stored file's `hash` and `createdAt`, read from the index without loading a blob. */
export async function listKeptFileHashes(): Promise<{ hash: string; createdAt: number }[]> {
   const ordered = db.keptFiles.orderBy('createdAt');
   // Both reads walk the same index in the same order, so they line up.
   const [hashes, createdAts] = await Promise.all([
      ordered.primaryKeys() as Promise<string[]>,
      ordered.keys() as Promise<number[]>,
   ]);
   return hashes.map((hash, index) => ({ hash, createdAt: createdAts[index] }));
}

/**
 * Deletes the files among `hashes` last written at or before `cutoff`, and returns what that freed. The age is
 * checked again in the deleting transaction: one kept again since it was listed is in use.
 */
export function deleteKeptFilesOlderThan(hashes: string[], cutoff: number): Promise<{ deleted: number; reclaimedBytes: number }> {
   return db.transaction('rw', db.keptFiles, async () => {
      const rows = (await db.keptFiles.bulkGet(hashes)).filter((row) => row !== undefined && row.createdAt <= cutoff) as KeptFileRecord[];
      await db.keptFiles.bulkDelete(rows.map(({ hash }) => hash));
      return { deleted: rows.length, reclaimedBytes: rows.reduce((total, { byteSize }) => total + byteSize, 0) };
   });
}

/** Bookkeeping written after each sweep; gates the periodic check. */
export interface KeptFileSweepRecord {
   /** Epoch ms the sweep ran. */
   at: number;
   /** Files left after the sweep; the periodic gate compares the live count against this. */
   assetCount: number;
   /** What triggered the sweep, for debugging. */
   reason: 'startup' | 'manual' | 'periodic';
   /** Why the sweep deleted nothing. Absent when it ran. */
   held?: CleanupHold;
}

/** The last sweep's bookkeeping, or `undefined` if never swept. */
export async function readLastKeptFileSweep(): Promise<KeptFileSweepRecord | undefined> {
   const row = await db.meta.get('keptFilesLastSwept');
   return row?.value as KeptFileSweepRecord | undefined;
}

/** Records the outcome of a sweep. */
export async function writeLastKeptFileSweep(record: KeptFileSweepRecord): Promise<void> {
   await db.meta.put({ key: 'keptFilesLastSwept', value: record });
}
