// -- Local Imports --
import { snapshotMapSubtree } from './mapCascade';
import { collectMapImageHashesFromTree, collectSharedAssetIdsFromTree } from './mapAssetCollect';
import { buildEmbeddedAssets, buildEmbeddedMapAssets, generateExportFilename, triggerBlobDownload } from '@/lib/utils/export-import';
import { collectExportedTags } from '@/lib/tags/tagPortability';
import { APP_VERSION } from '@/lib/config';

// -- Type Imports --
import type { ExportFile } from '@/lib/utils/export-import';
import type { FullMap } from '@/lib/types/map';
import type { TaggableEntityType } from '@/lib/tags/tagRecords';

/*
 * Serializes a whole map TREE to a `.cotm` FULL_MAP envelope and triggers the download. Reads the tree from the
 * repositories by root id (never off a drawer-item reference, which holds only `{ rootMapId }`), and embeds both
 * asset channels: shared covers/body images ride `assets`, node/layer images ride `mapAssets`. A map is
 * game-agnostic, so the envelope's game is NEUTRAL (the filename carries no game abbreviation, just "Map").
 * Tag membership travels too: every location (pin/region) plus the map's own drawer-item tag, their image bytes
 * folded into the shared `assets` map (not `mapAssets`, which stays map-image only).
 */

/**
 * Exports the map tree rooted at `rootMapId` to a downloaded `.cotm` file. `drawerItemId`, when given, carries
 * the map's own drawer-item tag membership so it re-applies on import. Throws when the root is absent.
 */
export async function exportMapById(rootMapId: string, drawerItemId?: string): Promise<void> {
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

   // Every pin/region is a `mapLocation`; the whole map is a `drawerItem`. Collect their tag membership to travel.
   const tagRefs: Array<{ entityType: TaggableEntityType; entityId: string }> = [
      ...snapshot.pins.map((pin) => ({ entityType: 'mapLocation' as const, entityId: pin.id })),
      ...snapshot.regions.map((region) => ({ entityType: 'mapLocation' as const, entityId: region.id })),
   ];
   if (drawerItemId) tagRefs.push({ entityType: 'drawerItem', entityId: drawerItemId });
   const collectedTags = await collectExportedTags(tagRefs);
   if (collectedTags) envelope.tags = collectedTags.channel;

   // Tag image bytes live in the shared asset store, so fold their hashes into the shared `assets` id set.
   const sharedIds = collectSharedAssetIdsFromTree(tree);
   if (collectedTags) for (const hash of collectedTags.imageHashes) sharedIds.add(hash);
   const shared = await buildEmbeddedAssets(sharedIds);
   if (shared) envelope.assets = shared;
   const mapAssets = await buildEmbeddedMapAssets(collectMapImageHashesFromTree(tree));
   if (mapAssets) envelope.mapAssets = mapAssets;

   const fileName = `${generateExportFilename('NEUTRAL', 'FULL_MAP', root.name)}.cotm`;
   triggerBlobDownload(fileName, new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' }));
}
