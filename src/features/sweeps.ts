// -- Local Imports --
import { FEATURES } from '@features';
import { isPeriodicSweepWarranted, runSweep } from '@/lib/assets/assetGarbageCollector';

// -- Type Imports --
import type { DataSweep } from './feature';

/**
 * Every sweep of stored files this build runs, in order: the images, then what its features store. The files of
 * an absent feature are never swept, since nothing here can tell which of them are still used.
 */
export const SWEEPS: readonly DataSweep[] = [
   { isWarranted: isPeriodicSweepWarranted, run: runSweep },
   ...FEATURES.flatMap(({ sweeps = [] }) => sweeps),
];
