// -- Local Imports --
import { collectReferencedMapHashes } from './collectReferencedMapHashes';
import {
   deleteMapAssets,
   getMapAssetByteSizes,
   listMapAssetHashes,
   readLastMapSweep,
   writeLastMapSweep,
} from './mapAssetRepository';
import {
   estimateStorageUsage,
   GRACE_WINDOW_MS,
   STORAGE_SOFT_CAP_BYTES,
   type SweepResult,
} from '@/lib/assets/assetGarbageCollector';
import { findCleanupHold } from '@/lib/storedContent/cleanupHold';
import { readStoredReferences } from '@/lib/storedContent/readStoredReferences';

/*
 * Mark-and-sweep garbage collection for stored map images: a parallel of the PDF collector, against
 * `db.mapAssets` only. The grace window and the soft cap are shared with the image collector (the cap
 * reads the whole-origin storage estimate, so it is global), while the count/grace bookkeeping is kept
 * per-store under its own meta key. Timer-free so it is directly unit-testable; scheduling lives in the
 * triggers, alongside the image + pdf sweeps.
 */

/**
 * Runs one map sweep: deletes map assets that are unreferenced AND older than the grace window, records
 * the bookkeeping the periodic gate reads, and returns the count and bytes reclaimed. The grace window
 * is the safety guard - a just-imported image whose map row has not yet been written is young and
 * protected.
 *
 * Deletes nothing while stored content cannot be read, and records why.
 *
 * @param reason - Which trigger invoked the sweep (recorded for debugging).
 */
export async function runMapSweep(reason: 'startup' | 'manual' | 'periodic'): Promise<SweepResult> {
   const stored = await readStoredReferences();
   const existing = await listMapAssetHashes();
   const now = Date.now();

   const held = findCleanupHold(stored);
   if (held) {
      await writeLastMapSweep({ at: now, assetCount: existing.length, reason, held });
      return { deleted: 0, reclaimedBytes: 0, held };
   }

   const referenced = await collectReferencedMapHashes(stored);

   const candidates = existing
      .filter((asset) => !referenced.has(asset.hash) && now - asset.createdAt >= GRACE_WINDOW_MS)
      .map((asset) => asset.hash);

   const reclaimedBytes = await getMapAssetByteSizes(candidates);
   await deleteMapAssets(candidates);
   await writeLastMapSweep({ at: now, assetCount: existing.length - candidates.length, reason });

   return { deleted: candidates.length, reclaimedBytes };
}

/**
 * Whether a periodic tick should actually sweep map images. True when the map asset count grew since
 * the last map sweep (new imports) or storage is over the soft cap; otherwise the tick is a no-op. Same
 * precision boundary as the pdf gate: an orphan created purely by re-importing does not grow the count,
 * so the forced startup and manual sweeps reclaim those.
 */
export async function isPeriodicMapSweepWarranted(): Promise<boolean> {
   const [existing, lastSweep] = await Promise.all([listMapAssetHashes(), readLastMapSweep()]);
   if (existing.length > (lastSweep?.assetCount ?? 0)) return true;
   // A held sweep frees nothing, so being over the cap is no reason to run it again.
   if (lastSweep?.held) return false;

   const usage = await estimateStorageUsage();
   return usage !== null && usage > STORAGE_SOFT_CAP_BYTES;
}
