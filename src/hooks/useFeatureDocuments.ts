// -- Local Imports --
import { FEATURE_UI } from '@features/ui';

// -- Type Imports --
import type { FeatureTabType } from '@/features/feature';
import type { ActiveDocument } from '@/features/ui/featureUi';

/** The active document of each feature, by its type of tab. At most one is not `null`. */
export type FeatureDocuments = Partial<Record<FeatureTabType, ActiveDocument | null>>;

export function useFeatureDocuments(): FeatureDocuments {
   return Object.fromEntries(FEATURE_UI.map((feature) => [feature.type, feature.useActiveDocument()]));
}
