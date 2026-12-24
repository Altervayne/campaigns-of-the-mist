// -- Local Imports --
import { collectReferencedMapHashes } from './collectReferencedMapHashes';
import {
   deleteMapTiles,
   getMapTileByteSizes,
   listMapTileMeta,
   pruneMapTileAccess,
   readLastMapTileSweep,
   writeLastMapTileSweep,
} from './mapTileRepository';
import {
   estimateStorageUsage,
   GRACE_WINDOW_MS,
   STORAGE_SOFT_CAP_BYTES,
   type SweepResult,
} from '@/lib/assets/assetGarbageCollector';
import { findCleanupHold } from '@/lib/storedContent/cleanupHold';
import { readStoredReferences } from '@/lib/storedContent/readStoredReferences';

/*
 * Mark-and-sweep garbage collection for generated map tiles, against `db.mapTiles` only. A tile is
 * retained when its `sourceHash` is still referenced by some map's `imageAssetHash` - the SAME referenced
 * set the source-image sweep uses - so tiles and their source are reclaimed together. Re-importing a
 * different image, or deleting a map, orphans its tiles; the sweep reclaims them after the grace window.
 * Timer-free (directly testable); scheduling lives in the triggers beside the image/pdf/map-asset sweeps.
 */

/**
 * Runs one tile sweep: deletes tiles whose source is unreferenced AND older than the grace window, records
 * the bookkeeping the periodic gate reads, and returns the count and bytes reclaimed.
 *
 * Deletes nothing while stored content cannot be read, and records why.
 *
 * @param reason - Which trigger invoked the sweep (recorded for debugging).
 */
export async function runMapTileSweep(reason: 'startup' | 'manual' | 'periodic'): Promise<SweepResult> {
   const stored = await readStoredReferences();
   const existing = await listMapTileMeta();
   const now = Date.now();

   const held = findCleanupHold(stored);
   if (held) {
      await writeLastMapTileSweep({ at: now, tileCount: existing.length, reason, held });
      return { deleted: 0, reclaimedBytes: 0, held };
   }

   const referenced = await collectReferencedMapHashes(stored);

   const candidates = existing
      .filter((tile) => !referenced.has(tile.sourceHash) && now - tile.createdAt >= GRACE_WINDOW_MS)
      .map((tile) => tile.key);

   const reclaimedBytes = await getMapTileByteSizes(candidates);
   await deleteMapTiles(candidates);
   await writeLastMapTileSweep({ at: now, tileCount: existing.length - candidates.length, reason });

   // Drop eviction-recency entries whose source no longer has any tile rows, so the access map cannot leak.
   const removed = new Set(candidates);
   const liveHashes = new Set(existing.filter((tile) => !removed.has(tile.key)).map((tile) => tile.sourceHash));
   await pruneMapTileAccess(liveHashes);

   return { deleted: candidates.length, reclaimedBytes };
}

/**
 * Whether a periodic tick should sweep tiles. True when the tile count grew since the last sweep (new
 * generation) or storage is over the soft cap; otherwise a no-op. An orphan created purely by deleting a
 * map does not grow the count, so the forced startup and manual sweeps reclaim those.
 */
export async function isPeriodicMapTileSweepWarranted(): Promise<boolean> {
   const [existing, lastSweep] = await Promise.all([listMapTileMeta(), readLastMapTileSweep()]);
   if (existing.length > (lastSweep?.tileCount ?? 0)) return true;
   // A held sweep frees nothing, so being over the cap is no reason to run it again.
   if (lastSweep?.held) return false;

   const usage = await estimateStorageUsage();
   return usage !== null && usage > STORAGE_SOFT_CAP_BYTES;
}
