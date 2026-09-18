// -- Asset Import --
import demoMapImageUrl from './demoMapImage.svg?url';

// -- Type Imports --
import type { MapDims } from '@/lib/types/map';

/*
 * The bundled placeholder image for the demo map's base texture. Imported as a bundle asset
 * (precached with the app shell, offline-safe), never fetched from the asset store and never
 * stored. Consumed only by the base-texture seam in `mapAssetRepository.getMapBlob`, which
 * short-circuits the demo hash to these bytes. Modest dimensions keep the node non-oversized, so
 * it renders as one texture with no tiling.
 */

/** URL of the bundled demo-map placeholder. */
export const DEMO_MAP_IMAGE_URL: string = demoMapImageUrl;

/** The bundled image's natural dimensions (the fixture's node dims), well under the single-image cap. */
export const DEMO_MAP_IMAGE_DIMS: MapDims = { width: 1600, height: 1000 };
