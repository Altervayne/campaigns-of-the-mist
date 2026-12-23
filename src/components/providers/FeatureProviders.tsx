// -- Local Imports --
import { FEATURE_UI } from '@features/ui';

// -- Type Imports --
import type { ReactNode } from 'react';

/** Wraps the app in the provider of each feature that has one, the first outermost. */
export function FeatureProviders({ children }: { children: ReactNode }) {
   return FEATURE_UI.reduceRight<ReactNode>((inner, { Provider }) => (Provider ? <Provider>{inner}</Provider> : inner), children);
}
