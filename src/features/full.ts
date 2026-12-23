// -- Local Imports --
import { mapsFeature } from './maps';
import { pdfFeature } from './pdf';

// -- Type Imports --
import type { Feature } from './feature';

/** Every feature. The order is the order their kinds are listed in. */
export const FEATURES: readonly Feature[] = [pdfFeature, mapsFeature];
