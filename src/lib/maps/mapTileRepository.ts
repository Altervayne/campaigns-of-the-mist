// -- Library Imports --
import { type Table } from 'dexie';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { overviewKey } from './mapTiling';
import { MapRepositoryError } from './mapErrors';
import { isDemoId } from '@/lib/tutorial/demo/demoSentinels';

// -- Type Imports --
import type { CleanupHold } from '@/lib/storedContent/cleanupHold';
import type { MapTileRecord } from './mapTileRecords';

/*
 * Framework-agnostic data-access layer for generated map tiles. Pure persistence: no React, no zustand,
 * no toasts, no console. Lives in the same Dexie database as the drawer; nothing outside this module
 * touches `db.mapTiles`. Rows are keyed by a source-namespaced string key and indexed on `sourceHash`
 * (the GC retention root) and `createdAt` (the grace window). Mirrors `mapAssetRepository`.
 */

async function runWriteTransaction<T>(tables: Table[], work: () => Promise<T>): Promise<T> {
   try {
      return await db.transaction('rw', tables, work);
   } catch (error) {
      throw new MapRepositoryError(
         `Map tile write transaction failed: ${error instanceof Error ? error.message : 'unknown error'}`,
         { cause: error },
      );
   }
}

/**
 * Stores one tile, dedup-aware: a row already present under `key` is left untouched (content-addressed,
 * so identical bytes are an identical row). Lets an interrupted generation resume by re-running the
 * worker and writing only the missing tiles.
 */
export function storeMapTile(input: { key: string; sourceHash: string; blob: Blob }): Promise<void> {
   // The demo map is non-oversized (no tiling), but guard so a demo source can never write a tile row.
   if (isDemoId(input.sourceHash)) return Promise.resolve();
   return runWriteTransaction([db.mapTiles], async () => {
      const alreadyStored = await db.mapTiles.where('key').equals(input.key).count();
      if (alreadyStored > 0) return;
      const record: MapTileRecord = {
         key: input.key,
         sourceHash: input.sourceHash,
         blob: input.blob,
         byteSize: input.blob.size,
         createdAt: Date.now(),
      };
      await db.mapTiles.add(record);
   });
}

/** Returns a tile's blob for `key`, or `undefined` when absent. */
export async function getMapTileBlob(key: string): Promise<Blob | undefined> {
   if (isDemoId(key)) return undefined; // a demo source is namespaced by its prefixed hash; never Dexie
   const record = await db.mapTiles.get(key);
   return record?.blob;
}

/** Whether a tile row exists for `key` (primary-key count; never loads the blob). */
export async function hasMapTile(key: string): Promise<boolean> {
   return (await db.mapTiles.where('key').equals(key).count()) > 0;
}

/**
 * Lists every tile's `key` + `sourceHash` + `createdAt` + `byteSize`, never the blobs - the "what exists"
 * side shared by the orphan GC and the eviction cache. Reads only the `createdAt` index and the keys it traverses.
 */
export async function listMapTileMeta(): Promise<
   { key: string; sourceHash: string; createdAt: number; byteSize: number }[]
> {
   const rows = await db.mapTiles.orderBy('createdAt').toArray();
   return rows.map((row) => ({
      key: row.key,
      sourceHash: row.sourceHash,
      createdAt: row.createdAt,
      byteSize: row.byteSize,
   }));
}

/** Bulk-deletes tiles by key. Idempotent. Used only by the GC sweep. */
export function deleteMapTiles(keys: string[]): Promise<void> {
   return runWriteTransaction([db.mapTiles], async () => {
      await db.mapTiles.bulkDelete(keys);
   });
}

/**
 * Deletes every full-res tile (`${sourceHash}/${col}_${row}`) for a source but NEVER its overview
 * (`${sourceHash}/ov`), returning the bytes freed. Powers the eviction cache: the overview stays resident
 * and the full-res tiles regenerate from the retained source on next open.
 */
export function deleteFullResTilesForSource(sourceHash: string): Promise<number> {
   const keepKey = overviewKey(sourceHash);
   return runWriteTransaction([db.mapTiles], async () => {
      const rows = await db.mapTiles.where('sourceHash').equals(sourceHash).toArray();
      const victims = rows.filter((row) => row.key !== keepKey);
      await db.mapTiles.bulkDelete(victims.map((row) => row.key));
      return victims.reduce((total, row) => total + row.byteSize, 0);
   });
}

/** Sums the `byteSize` of the given tiles, for reporting how much a sweep reclaimed. */
export async function getMapTileByteSizes(keys: string[]): Promise<number> {
   if (keys.length === 0) return 0;
   const rows = await db.mapTiles.bulkGet(keys);
   return rows.reduce((total, row) => total + (row?.byteSize ?? 0), 0);
}

/** Deletes all tile rows (powers "Reset app"). */
export function clearAllMapTiles(): Promise<void> {
   return runWriteTransaction([db.mapTiles], async () => {
      await db.mapTiles.clear();
   });
}

/** Bookkeeping written after each tile sweep; gates the periodic check. Twin of `MapAssetSweepRecord`. */
export interface MapTileSweepRecord {
   at: number;
   /** Tile count remaining after the sweep; the periodic gate compares the live count against this. */
   tileCount: number;
   reason: 'startup' | 'manual' | 'periodic';
   /** Why the sweep deleted nothing. Absent when it ran, and on older rows. */
   held?: CleanupHold;
}

/** Reads the last tile sweep bookkeeping from the `meta` store, or `undefined` if never swept. */
export async function readLastMapTileSweep(): Promise<MapTileSweepRecord | undefined> {
   const row = await db.meta.get('mapTilesLastSwept');
   return row?.value as MapTileSweepRecord | undefined;
}

/** Records the outcome of a tile sweep in the `meta` store, for the periodic pressure gate. */
export async function writeLastMapTileSweep(record: MapTileSweepRecord): Promise<void> {
   await db.meta.put({ key: 'mapTilesLastSwept', value: record });
}

/** The last-viewed map, keyed by `sourceHash`; the LRU recency the eviction cache evicts coldest-first by. */
const MAP_TILE_ACCESS_KEY = 'mapTilesLastAccess';

/** Reads the sourceHash -> last-viewed epoch-ms map from the `meta` store, or `{}` if never written. */
export async function readMapTileAccess(): Promise<Record<string, number>> {
   const row = await db.meta.get(MAP_TILE_ACCESS_KEY);
   return (row?.value as Record<string, number> | undefined) ?? {};
}

/** Stamps `sourceHash` as viewed now (read-modify-write the single access row). */
export async function touchMapTileAccess(sourceHash: string): Promise<void> {
   if (isDemoId(sourceHash)) return; // a demo source has no tiles; never stamp the access row
   const access = await readMapTileAccess();
   access[sourceHash] = Date.now();
   await db.meta.put({ key: MAP_TILE_ACCESS_KEY, value: access });
}

/** Drops access entries for sources that no longer have any tile rows, so the map cannot leak stale keys. */
export async function pruneMapTileAccess(liveHashes: Set<string>): Promise<void> {
   const access = await readMapTileAccess();
   let changed = false;
   for (const hash of Object.keys(access)) {
      if (!liveHashes.has(hash)) {
         delete access[hash];
         changed = true;
      }
   }
   if (changed) await db.meta.put({ key: MAP_TILE_ACCESS_KEY, value: access });
}
