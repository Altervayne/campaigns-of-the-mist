// -- Local Imports --
import {
   deleteKeptFilesOlderThan,
   listKeptFileHashes,
   readLastKeptFileSweep,
   writeLastKeptFileSweep,
} from './keptFileRepository';
import {
   estimateStorageUsage,
   GRACE_WINDOW_MS,
   STORAGE_SOFT_CAP_BYTES,
   type SweepResult,
} from '@/lib/assets/assetGarbageCollector';
import { findCleanupHold } from '@/lib/storedContent/cleanupHold';
import { readStoredReferences } from '@/lib/storedContent/readStoredReferences';

/*
 * Mark-and-sweep garbage collection for the files kept as is: a parallel of the image `assetGarbageCollector`,
 * against `db.keptFiles` only, with the shared grace window, soft cap and hold. A file is referenced by the
 * `payloadHash` of a `KEPT_FILE` drawer item, or by anything this build cannot read that names it.
 */

/** Deletes the kept files no item uses that are older than the grace window. Deletes nothing while on hold. */
export async function runKeptFileSweep(reason: 'startup' | 'manual' | 'periodic'): Promise<SweepResult> {
   const stored = await readStoredReferences();
   const existing = await listKeptFileHashes();
   const now = Date.now();

   const held = findCleanupHold(stored);
   if (held) {
      await writeLastKeptFileSweep({ at: now, assetCount: existing.length, reason, held });
      return { deleted: 0, reclaimedBytes: 0, held };
   }

   const cutoff = now - GRACE_WINDOW_MS;
   const candidates = existing
      .filter(({ hash, createdAt }) => !stored.keptFiles.has(hash) && !stored.anyStore.has(hash) && createdAt <= cutoff)
      .map(({ hash }) => hash);

   const result = await deleteKeptFilesOlderThan(candidates, cutoff);
   await writeLastKeptFileSweep({ at: now, assetCount: existing.length - result.deleted, reason });
   return result;
}

/** Whether a periodic tick should sweep: the file count grew since the last sweep, or storage is over the soft cap. */
export async function isPeriodicKeptFileSweepWarranted(): Promise<boolean> {
   const [existing, lastSweep] = await Promise.all([listKeptFileHashes(), readLastKeptFileSweep()]);
   if (existing.length > (lastSweep?.assetCount ?? 0)) return true;
   // A held sweep frees nothing, so being over the cap is no reason to run it again.
   if (lastSweep?.held) return false;

   const usage = await estimateStorageUsage();
   return usage !== null && usage > STORAGE_SOFT_CAP_BYTES;
}
