// -- Local Imports --
import { deleteMapDrawerItem } from '@/lib/maps/mapDrawerItem';
import { exportMapById } from '@/lib/maps/mapExport';
import { isPeriodicMapSweepWarranted, runMapSweep } from '@/lib/maps/mapGarbageCollector';
import { hasWholeMap, importMapTree } from '@/lib/maps/mapImport';
import { isMapTileEvictionWarranted, runMapTileEviction } from '@/lib/maps/mapTileEviction';
import { isPeriodicMapTileSweepWarranted, runMapTileSweep } from '@/lib/maps/mapTileGarbageCollector';
import { useMapStore } from '@/lib/stores/mapStore';
import { mapKind } from '@/lib/workspaceKind/mapKind';

// -- Type Imports --
import type { DataSweep, Feature } from './feature';

/** Trims the tiles of the maps seen longest ago. Spares the open one, except at startup. */
const evictTiles: DataSweep['run'] = (reason) =>
   runMapTileEviction(reason, reason === 'startup' ? null : useMapStore.getState().map?.imageAssetHash ?? null);

/** Maps: their tabs and everything that draws or edits one. */
export const mapsFeature: Feature = {
   kind: mapKind,
   loadView: () => import('@/components/organisms/map/MapWorkspace').then((m) => ({ default: m.MapWorkspace })),
   drawer: { importMap: importMapTree, hasWholeMap, exportMap: exportMapById, deleteMap: deleteMapDrawerItem },
   sweeps: [
      { isWarranted: isPeriodicMapSweepWarranted, run: runMapSweep },
      { isWarranted: isPeriodicMapTileSweepWarranted, run: runMapTileSweep, evict: { isWarranted: isMapTileEvictionWarranted, run: evictTiles } },
   ],
};
