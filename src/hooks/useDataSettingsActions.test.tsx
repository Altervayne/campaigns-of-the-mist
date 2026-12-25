// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

// -- Local Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';

// -- Type Imports --
import type { CharacterRecord } from '@/lib/character/characterRecords';
import type { MapAssetRecord } from '@/lib/maps/mapAssetRecords';
import type { MapTileRecord } from '@/lib/maps/mapTileRecords';
import type { MapNode, MapRegion, MapPin } from '@/lib/types/map';
import type { TagRecord, TagAssignmentRecord } from '@/lib/tags/tagRecords';

/*
 * Covers the two storage-management handlers against fake-indexeddb + jsdom. "Reset app" must wipe every
 * non-meta store (the map tables included, and meta preserved); "Reclaim image space" must fold the map
 * image + tile sweeps into the same reclaimed-bytes readout as the image + PDF sweeps.
 */

const { toastSuccess, toastError } = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, opts?: unknown) => ({ key, opts }) }) }));
vi.mock('react-hot-toast', () => ({
   default: Object.assign(vi.fn(), { success: toastSuccess, error: toastError }),
}));

import { useDataSettingsActions } from './useDataSettingsActions';

/** A synthetic map node keyed by `id`, with no image so it references no blob. */
function seedMap(id: string): Promise<string> {
   const node = { id, parentMapId: null, name: 'Map', imageAssetHash: null, order: 0 } as unknown as MapNode;
   return drawerDatabase.maps.add(node);
}

/** An unreferenced, old map image so the sweep reclaims it and counts its bytes. */
function seedOrphanMapAsset(hash: string, byteSize: number): Promise<string> {
   const record: MapAssetRecord = {
      hash, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }),
      mime: 'image/webp', width: 4, height: 4, byteSize, createdAt: 1,
   };
   return drawerDatabase.mapAssets.add(record);
}

/** An unreferenced, old map tile so the sweep reclaims it and counts its bytes. */
function seedOrphanMapTile(key: string, byteSize: number): Promise<string> {
   const record: MapTileRecord = {
      key, sourceHash: 'src-dead', blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }),
      byteSize, createdAt: 1,
   };
   return drawerDatabase.mapTiles.add(record);
}

async function wipeAll(): Promise<void> {
   for (const table of drawerDatabase.tables) await table.clear();
}

beforeEach(async () => {
   toastSuccess.mockClear();
   toastError.mockClear();
   await wipeAll();
});

afterEach(() => {
   cleanup();
});

describe('handleAppReset', () => {
   it('clears every non-meta store (map tables included) and preserves meta', async () => {
      // A representative row per domain plus all five map tables, and a meta row that must survive.
      await drawerDatabase.characters.add({ id: 'char-1', name: 'Aria', game: 'LEGENDS', updatedAt: 1, drawerItemId: null, schemaVersion: 1, character: { id: 'char-1' } } as unknown as CharacterRecord);
      await drawerDatabase.tags.add({ id: 'tag-1', name: 'NPC', order: 'a0', updatedAt: 1 } as unknown as TagRecord);
      await drawerDatabase.tagAssignments.add({ id: 'ta-1', tagId: 'tag-1', entityType: 'character', entityId: 'char-1' } as unknown as TagAssignmentRecord);
      await seedMap('map-1');
      await seedOrphanMapAsset('hash-1', 1000);
      await seedOrphanMapTile('tile-1', 1000);
      await drawerDatabase.mapRegions.add({ id: 'region-1', parentMapId: 'map-1' } as unknown as MapRegion);
      await drawerDatabase.mapPins.add({ id: 'pin-1', mapId: 'map-1' } as unknown as MapPin);
      await drawerDatabase.meta.put({ key: 'schemaVersion', value: 14 });

      const { result } = renderHook(() => useDataSettingsActions());
      await act(async () => { await result.current.handleAppReset(); });

      for (const table of drawerDatabase.tables) {
         if (table.name === 'meta') continue;
         expect(await table.count()).toBe(0);
      }
      expect(await drawerDatabase.meta.get('schemaVersion')).toMatchObject({ value: 14 });
   });
});

describe('handleReclaimImageSpace', () => {
   it('sweeps orphan map images + tiles into the reclaimed readout, and leaves them alone in a version without maps', async () => {
      // No map references either blob, so both are orphans; large bytes make the reclaimed total nonzero.
      await seedOrphanMapAsset('hash-orphan', 3_000_000);
      await seedOrphanMapTile('tile-orphan', 2_000_000);

      const { result } = renderHook(() => useDataSettingsActions());
      await act(async () => { await result.current.handleReclaimImageSpace(); });

      if (!hasItemFeature('MAP')) {
         expect(await drawerDatabase.mapAssets.count()).toBe(1);
         expect(await drawerDatabase.mapTiles.count()).toBe(1);
         expect(toastSuccess).toHaveBeenCalledExactlyOnceWith({ key: 'SettingsDialog.storage.nothing', opts: undefined });
         return;
      }

      expect(await drawerDatabase.mapAssets.count()).toBe(0);
      expect(await drawerDatabase.mapTiles.count()).toBe(0);

      expect(toastSuccess).toHaveBeenCalledTimes(1);
      const arg = toastSuccess.mock.calls[0][0] as { key: string; opts: { count: number; mb: string } };
      expect(arg.key).toBe('SettingsDialog.storage.reclaimed');
      expect(arg.opts.count).toBe(2);
      expect(Number(arg.opts.mb)).toBeGreaterThan(0);
   });
});
