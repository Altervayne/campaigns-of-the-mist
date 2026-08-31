// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { isPeriodicMapTileSweepWarranted, runMapTileSweep } from './mapTileGarbageCollector';
import { overviewKey, tileKey } from './mapTiling';

// -- Type Imports --
import type { MapTileRecord } from './mapTileRecords';
import type { MapNode } from '@/lib/types/map';

/*
 * Unit tests for the map-tile mark-and-sweep against fake-indexeddb. Tiles are inserted with controlled
 * `createdAt` so the grace window is exercised deterministically; a tile is referenced when its
 * `sourceHash` matches some map's `imageAssetHash`. Timer-free, so driven directly.
 */

const GRACE_MS = 5 * 60 * 1000;

/** Inserts a synthetic tile row for a source, with a controlled age. */
function seedTile(key: string, sourceHash: string, ageMs: number, byteSize = 1000): Promise<string> {
   const record: MapTileRecord = {
      key,
      sourceHash,
      blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' }),
      byteSize,
      createdAt: Date.now() - ageMs,
   };
   return drawerDatabase.mapTiles.add(record);
}

/** Stores a map row whose `imageAssetHash` references `sourceHash`, so its tiles count as referenced. */
function referenceViaMap(id: string, sourceHash: string): Promise<string> {
   const node: MapNode = {
      id,
      parentMapId: null,
      name: 'Map',
      imageAssetHash: sourceHash,
      dims: { width: 12000, height: 8000 },
      viewport: null,
      tileset: { tileSize: 2048, cols: 6, rows: 4, overview: { width: 4096, height: 2731 }, status: 'ready' },
      order: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
   };
   return drawerDatabase.maps.add(node);
}

beforeEach(async () => {
   await Promise.all([drawerDatabase.mapTiles.clear(), drawerDatabase.maps.clear(), drawerDatabase.meta.clear()]);
});

describe('runMapTileSweep', () => {
   it('reclaims an unreferenced source\'s tiles past the grace window and retains referenced ones', async () => {
      // Referenced source: a map points at it; its tiles must survive.
      await referenceViaMap('map-1', 'src-live');
      await seedTile(overviewKey('src-live'), 'src-live', GRACE_MS + 1000);
      await seedTile(tileKey('src-live', 0, 0), 'src-live', GRACE_MS + 1000);
      // Orphaned source: no map references it; its old tiles are reclaimed.
      await seedTile(overviewKey('src-dead'), 'src-dead', GRACE_MS + 1000);
      await seedTile(tileKey('src-dead', 0, 0), 'src-dead', GRACE_MS + 1000);
      await seedTile(tileKey('src-dead', 1, 0), 'src-dead', GRACE_MS + 1000);

      const result = await runMapTileSweep('manual');

      expect(result.deleted).toBe(3);
      expect(await drawerDatabase.mapTiles.count()).toBe(2);
      expect(await drawerDatabase.mapTiles.get(overviewKey('src-live'))).toBeTruthy();
      expect(await drawerDatabase.mapTiles.get(overviewKey('src-dead'))).toBeUndefined();
   });

   it('protects a fresh orphan within the grace window', async () => {
      await seedTile(overviewKey('src-young'), 'src-young', 1000); // just generated, no map yet
      const result = await runMapTileSweep('manual');
      expect(result.deleted).toBe(0);
      expect(await drawerDatabase.mapTiles.count()).toBe(1);
   });
});

describe('isPeriodicMapTileSweepWarranted', () => {
   it('is warranted after the tile count grows since the last sweep', async () => {
      await seedTile(tileKey('src-a', 0, 0), 'src-a', 1000);
      // No prior sweep bookkeeping: any existing tile means the count grew from zero.
      expect(await isPeriodicMapTileSweepWarranted()).toBe(true);
   });
});
