// -- Library Imports --
import { beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { isMapTileEvictionWarranted, runMapTileEviction } from './mapTileEviction';
import { touchMapTileAccess } from './mapTileRepository';
import { overviewKey, tileKey } from './mapTiling';
import { STORAGE_SOFT_CAP_BYTES } from '@/lib/assets/assetGarbageCollector';

// -- Type Imports --
import type { MapTileRecord } from './mapTileRecords';
import type { MapNode, MapTileset } from '@/lib/types/map';

/*
 * Unit tests for the pressure-driven full-res tile eviction cache against fake-indexeddb. Storage usage is
 * mocked so pressure is driven deterministically; tiles and maps are seeded with controlled byte sizes and
 * access recency. Proves the hard invariants: overview + source are never touched, the open map is never
 * evicted, and only the coldest maps lose their regenerable full-res tiles. Timer-free, so driven directly.
 */

// Mutable holder the mocked `estimateStorageUsage` reads, so each test sets the origin usage it simulates.
const storage = vi.hoisted(() => ({ usage: null as number | null }));
vi.mock('@/lib/assets/assetGarbageCollector', async (importOriginal) => {
   const actual = await importOriginal<typeof import('@/lib/assets/assetGarbageCollector')>();
   return { ...actual, estimateStorageUsage: () => Promise.resolve(storage.usage) };
});

const MB = 1024 * 1024;
/** The internal `meta` key eviction reads LRU recency from; written directly to control order deterministically. */
const ACCESS_KEY = 'mapTilesLastAccess';

/** Inserts a synthetic tile row for a source, with a controlled byte size. */
function seedTile(key: string, sourceHash: string, byteSize: number): Promise<string> {
   const record: MapTileRecord = {
      key,
      sourceHash,
      blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' }),
      byteSize,
      createdAt: Date.now(),
   };
   return drawerDatabase.mapTiles.add(record);
}

/** Seeds an oversized source: its always-resident overview plus `fullResCount` full-res tiles of `bytesEach`. */
async function seedTiledSource(sourceHash: string, fullResCount: number, bytesEach: number): Promise<void> {
   await seedTile(overviewKey(sourceHash), sourceHash, 1000);
   for (let col = 0; col < fullResCount; col += 1) await seedTile(tileKey(sourceHash, col, 0), sourceHash, bytesEach);
}

/** Stores a map node with a tileset, optionally backed by an assembly layer source instead of its baked hash. */
function seedMap(
   id: string,
   imageAssetHash: string,
   opts?: { status?: MapTileset['status']; assemblyHash?: string },
): Promise<string> {
   const node: MapNode = {
      id,
      parentMapId: null,
      name: 'Map',
      imageAssetHash,
      dims: { width: 12000, height: 8000 },
      viewport: null,
      tileset: { tileSize: 2048, cols: 6, rows: 4, overview: { width: 4096, height: 2731 }, status: opts?.status ?? 'ready' },
      order: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
   };
   if (opts?.assemblyHash) {
      node.assembly = {
         images: [{ id: 'layer-1', assetHash: opts.assemblyHash, dims: { width: 100, height: 100 }, x: 0, y: 0, scale: 1, rotation: 0, z: 0 }],
      };
   }
   return drawerDatabase.maps.add(node);
}

/** Writes the LRU access map directly so recency ordering is deterministic (no real-time dependence). */
function setAccess(access: Record<string, number>): Promise<string> {
   return drawerDatabase.meta.put({ key: ACCESS_KEY, value: access });
}

beforeEach(async () => {
   storage.usage = null;
   await Promise.all([drawerDatabase.mapTiles.clear(), drawerDatabase.maps.clear(), drawerDatabase.meta.clear()]);
});

describe('isMapTileEvictionWarranted', () => {
   it('is false at or under the soft cap and true over it', async () => {
      storage.usage = STORAGE_SOFT_CAP_BYTES;
      expect(await isMapTileEvictionWarranted()).toBe(false);
      storage.usage = STORAGE_SOFT_CAP_BYTES + 1;
      expect(await isMapTileEvictionWarranted()).toBe(true);
   });

   it('is false when the estimate API is unavailable', async () => {
      storage.usage = null;
      expect(await isMapTileEvictionWarranted()).toBe(false);
   });
});

describe('runMapTileEviction', () => {
   it('is a no-op when usage is at or under the soft cap', async () => {
      await seedTiledSource('src-a', 2, 100 * MB);
      await seedMap('map-a', 'src-a');
      storage.usage = STORAGE_SOFT_CAP_BYTES;

      const result = await runMapTileEviction('manual');

      expect(result).toEqual({ deleted: 0, reclaimedBytes: 0 });
      expect(await drawerDatabase.mapTiles.count()).toBe(3); // overview + 2 full-res, untouched
   });

   it('evicts the coldest map first and stops once enough is freed, keeping the overview', async () => {
      await seedTiledSource('src-cold', 2, 100 * MB);
      await seedTiledSource('src-warm', 2, 100 * MB);
      await seedMap('map-cold', 'src-cold');
      await seedMap('map-warm', 'src-warm');
      await setAccess({ 'src-cold': 1000, 'src-warm': 2000 }); // cold viewed earlier
      storage.usage = STORAGE_SOFT_CAP_BYTES + 50 * MB;

      const result = await runMapTileEviction('periodic');

      // One source (200 MB of full-res) covers the ~87.5 MB to free, so only the coldest is evicted.
      expect(result.deleted).toBe(2);
      expect(result.reclaimedBytes).toBe(200 * MB);
      // Cold: full-res gone, overview kept.
      expect(await drawerDatabase.mapTiles.get(tileKey('src-cold', 0, 0))).toBeUndefined();
      expect(await drawerDatabase.mapTiles.get(overviewKey('src-cold'))).toBeTruthy();
      // Warm: fully intact.
      expect(await drawerDatabase.mapTiles.get(tileKey('src-warm', 0, 0))).toBeTruthy();
      expect(await drawerDatabase.mapTiles.get(overviewKey('src-warm'))).toBeTruthy();
      // Node status: cold flipped to evicted, warm unchanged.
      expect((await drawerDatabase.maps.get('map-cold'))?.tileset?.status).toBe('evicted');
      expect((await drawerDatabase.maps.get('map-warm'))?.tileset?.status).toBe('ready');
   });

   it('never evicts the open map, even when it is the coldest', async () => {
      await seedTiledSource('src-open', 2, 100 * MB);
      await seedTiledSource('src-other', 2, 100 * MB);
      await seedMap('map-open', 'src-open');
      await seedMap('map-other', 'src-other');
      await setAccess({ 'src-open': 1000, 'src-other': 2000 }); // open map is coldest
      storage.usage = STORAGE_SOFT_CAP_BYTES + 50 * MB;

      const result = await runMapTileEviction('periodic', 'src-open');

      expect(result.deleted).toBe(2);
      // Open map protected despite being coldest; the other is evicted instead.
      expect(await drawerDatabase.mapTiles.get(tileKey('src-open', 0, 0))).toBeTruthy();
      expect(await drawerDatabase.mapTiles.get(tileKey('src-other', 0, 0))).toBeUndefined();
      expect((await drawerDatabase.maps.get('map-open'))?.tileset?.status).toBe('ready');
      expect((await drawerDatabase.maps.get('map-other'))?.tileset?.status).toBe('evicted');
   });

   it('flips every node backed by an evicted source, via baked hash or assembly layer', async () => {
      await seedTiledSource('src-shared', 2, 100 * MB);
      await seedMap('map-baked', 'src-shared'); // references via imageAssetHash
      await seedMap('map-assembly', 'src-other', { assemblyHash: 'src-shared' }); // references via assembly layer
      storage.usage = STORAGE_SOFT_CAP_BYTES + 50 * MB;

      await runMapTileEviction('manual');

      expect((await drawerDatabase.maps.get('map-baked'))?.tileset?.status).toBe('evicted');
      expect((await drawerDatabase.maps.get('map-assembly'))?.tileset?.status).toBe('evicted');
   });

   it('respects recency: touching a map warms it so the other is evicted first', async () => {
      await seedTiledSource('src-a', 2, 100 * MB);
      await seedTiledSource('src-b', 2, 100 * MB);
      await seedMap('map-a', 'src-a');
      await seedMap('map-b', 'src-b');
      await setAccess({ 'src-a': 1000, 'src-b': 2000 }); // a is coldest
      await touchMapTileAccess('src-a'); // now the warmest, so b becomes the coldest
      storage.usage = STORAGE_SOFT_CAP_BYTES + 50 * MB;

      const result = await runMapTileEviction('periodic');

      expect(result.deleted).toBe(2);
      expect(await drawerDatabase.mapTiles.get(tileKey('src-a', 0, 0))).toBeTruthy();
      expect(await drawerDatabase.mapTiles.get(tileKey('src-b', 0, 0))).toBeUndefined();
   });
});
