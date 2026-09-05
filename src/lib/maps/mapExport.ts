// -- Local Imports --
import { snapshotMapSubtree } from './mapCascade';
import { collectMapImageHashesFromTree, collectSharedAssetIdsFromTree } from './mapAssetCollect';
import { buildEmbeddedAssets, buildEmbeddedMapAssets, generateExportFilename, triggerBlobDownload } from '@/lib/utils/export-import';
import { APP_VERSION } from '@/lib/config';

// -- Type Imports --
import type { ExportFile } from '@/lib/utils/export-import';
import type { FullMap } from '@/lib/types/map';

/*
 * Serializes a whole map TREE to a `.cotm` FULL_MAP envelope and triggers the download. Reads the tree from the
 * repositories by root id (never off a drawer-item reference, which holds only `{ rootMapId }`), and embeds both
 * asset channels: shared covers/body images ride `assets`, node/layer images ride `mapAssets`. A map is
 * game-agnostic, so the envelope's game is NEUTRAL (the filename carries no game abbreviation, just "Map").
 */

/** Exports the map tree rooted at `rootMapId` to a downloaded `.cotm` file. Throws when the root is absent. */
export async function exportMapById(rootMapId: string): Promise<void> {
   const snapshot = await snapshotMapSubtree(rootMapId);
   if (!snapshot) throw new Error(`Map ${rootMapId} not found.`);
   const root = snapshot.maps.find((node) => node.id === rootMapId)!;
   const tree: FullMap = { rootId: rootMapId, name: root.name, maps: snapshot.maps, regions: snapshot.regions, pins: snapshot.pins };

   const envelope: ExportFile = {
      fileType: 'FULL_MAP',
      game: 'NEUTRAL',
      version: APP_VERSION,
      content: tree,
   };
   const shared = await buildEmbeddedAssets(collectSharedAssetIdsFromTree(tree));
   if (shared) envelope.assets = shared;
   const mapAssets = await buildEmbeddedMapAssets(collectMapImageHashesFromTree(tree));
   if (mapAssets) envelope.mapAssets = mapAssets;

   const fileName = `${generateExportFilename('NEUTRAL', 'FULL_MAP', root.name)}.cotm`;
   triggerBlobDownload(fileName, new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' }));
}
