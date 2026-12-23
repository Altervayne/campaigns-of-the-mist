// -- Type Imports --
import type { Feature } from './feature';

/** No feature at all. Never shipped: it lets `check-feature-graph.mjs` find what still ties the app to PDFs. */
export const FEATURES: readonly Feature[] = [];
