// -- Local Imports --
import { FEATURE_UI } from '@features/ui';

// -- Type Imports --
import type { FeatureTabType } from '@/features/feature';
import type { FeatureUi } from './featureUi';

/** `part` of every feature in this build, by its type of tab. */
export function byTabType<Part extends keyof FeatureUi>(part: Part): Partial<Record<FeatureTabType, FeatureUi[Part]>> {
   return Object.fromEntries(FEATURE_UI.map((feature) => [feature.type, feature[part]]));
}
