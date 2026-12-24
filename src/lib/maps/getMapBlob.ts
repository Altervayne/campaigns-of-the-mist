// -- Local Imports --
import { getMapAsset } from './mapAssetRepository';
import { isDemoId } from '@/lib/tutorial/demo/demoSentinels';
import { DEMO_MAP_IMAGE_URL } from '@/lib/tutorial/demo/demoMapImage';

/** Returns just the stored blob for `hash`, or `undefined` when no such asset exists. */
export async function getMapBlob(hash: string): Promise<Blob | undefined> {
   // The demo map's base texture short-circuits to the bundled image (mirrors the portrait seam), never Dexie.
   if (isDemoId(hash)) return (await fetch(DEMO_MAP_IMAGE_URL)).blob();
   return (await getMapAsset(hash))?.blob;
}
