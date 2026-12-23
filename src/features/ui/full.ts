// -- Local Imports --
import { mapsUi } from './maps';
import { pdfUi } from './pdf';

// -- Type Imports --
import type { FeatureUi } from './featureUi';

/** Every feature. The order is the order their parts are listed in. */
export const FEATURE_UI: readonly FeatureUi[] = [pdfUi, mapsUi];
