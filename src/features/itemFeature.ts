// -- Local Imports --
import { FEATURES } from '@features';

// -- Type Imports --
import type { GeneralItemType } from '@/lib/types/drawer';
import type { FeatureTabType } from './feature';

/** The drawer items that belong to a feature, by the tab they open in. */
const FEATURE_TAB: Partial<Record<GeneralItemType, FeatureTabType>> = { PDF: 'pdf', MAP: 'map' };

/** Whether this build knows what to do with an item of `type`. False only for one of a feature it does not have. */
export function hasItemFeature(type: GeneralItemType): boolean {
   const tab = FEATURE_TAB[type];
   return !tab || FEATURES.some(({ kind }) => kind.type === tab);
}
