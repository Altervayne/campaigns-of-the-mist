// -- Local Imports --
import { listAllMaps, setMapTilesetStatus } from './mapRepository';
import {
   deleteFullResTilesForSource,
   listMapTileMeta,
   readMapTileAccess,
} from './mapTileRepository';
import { overviewKey } from './mapTiling';
import {
   estimateStorageUsage,
   STORAGE_SOFT_CAP_BYTES,
   type SweepResult,
} from '@/lib/assets/assetGarbageCollector';

/*
 * Pressure-driven LRU eviction for full-res map tiles, against `db.mapTiles` only. Oversized maps keep an
 * always-resident overview plus full-res tiles; the tiles are an evictable CACHE regenerable from the source
 * (always retained in `mapAssets`). Under real storage pressure this drops the full-res tiles of the least-
 * recently-viewed maps - never the overview, never the source, never the open map - and they regenerate on
 * next open (the same path that resumes an interrupted generation). Distinct from the orphan GC
 * (`runMapTileSweep`), which reclaims tiles of deleted/re-imported maps; both compose in the sweep flow.
 *
 * Two-level data shape: tiles are keyed by `sourceHash` (shared/dedup'd across maps), but `tileset.status`
 * lives per map NODE, so one evicted hash may flip several nodes `evicted`. Timer-free (directly testable);
 * scheduling lives in the triggers beside the sweeps.
 */

/**
 * After eviction, aim to bring origin usage under this fraction of the soft cap, so a freshly-evicted state
 * does not immediately re-trigger on the next tick.
 */
export const MAP_TILE_EVICTION_TARGET = 0.85;

/** Whether eviction is warranted: the origin estimate is available AND over the soft cap. A light user never evicts. */
export async function isMapTileEvictionWarranted(): Promise<boolean> {
   const usage = await estimateStorageUsage();
   return usage !== null && usage > STORAGE_SOFT_CAP_BYTES;
}

/**
 * Evicts the full-res tiles of the coldest maps until origin usage is projected under the target, or no
 * candidate remains. Never touches overviews or source blobs, and never evicts `liveSourceHash` (the open map).
 *
 * @param _reason - Which trigger invoked the eviction; present for call-site parity with the sweeps.
 * @param liveSourceHash - The currently-open map's source hash, protected from eviction; `null` when none.
 */
export async function runMapTileEviction(
   _reason: 'startup' | 'manual' | 'periodic',
   liveSourceHash?: string | null,
): Promise<SweepResult> {
   const usage = await estimateStorageUsage();
   if (usage === null || usage <= STORAGE_SOFT_CAP_BYTES) return { deleted: 0, reclaimedBytes: 0 };

   const bytesToFree = usage - STORAGE_SOFT_CAP_BYTES * MAP_TILE_EVICTION_TARGET;

   // Group FULL-RES tiles (exclude each source's overview) by sourceHash, summing bytes and counting rows.
   const tiles = await listMapTileMeta();
   const perHash = new Map<string, { bytes: number; count: number }>();
   for (const tile of tiles) {
      if (tile.key === overviewKey(tile.sourceHash)) continue;
      const entry = perHash.get(tile.sourceHash) ?? { bytes: 0, count: 0 };
      entry.bytes += tile.byteSize;
      entry.count += 1;
      perHash.set(tile.sourceHash, entry);
   }

   // Candidates: every hash with full-res tiles except the open map, coldest (least-recently-viewed) first.
   // A hash with no access entry is treated as epoch 0, so it sorts coldest.
   const access = await readMapTileAccess();
   const candidates = [...perHash.keys()]
      .filter((hash) => hash !== liveSourceHash)
      .sort((a, b) => (access[a] ?? 0) - (access[b] ?? 0));

   const maps = await listAllMaps();

   let reclaimedBytes = 0;
   let deleted = 0;
   for (const hash of candidates) {
      if (reclaimedBytes >= bytesToFree) break;
      reclaimedBytes += await deleteFullResTilesForSource(hash);
      deleted += perHash.get(hash)?.count ?? 0;
      // Flip every node backed by this source (baked background or assembly layer) that still has a tileset.
      for (const node of maps) {
         if (!node.tileset) continue;
         const backedByHash =
            node.imageAssetHash === hash || (node.assembly?.images.some((img) => img.assetHash === hash) ?? false);
         if (backedByHash) await setMapTilesetStatus(node.id, 'evicted');
      }
   }

   return { deleted, reclaimedBytes };
}
