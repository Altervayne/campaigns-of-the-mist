// -- Local Imports --
import { FEATURES } from '@features';

// -- Type Imports --
import type { FeatureDrawer } from './feature';

/** What the features of this build do with files and drawer items. */
export const FEATURE_DRAWER: FeatureDrawer = Object.assign({}, ...FEATURES.map(({ drawer }) => drawer));
