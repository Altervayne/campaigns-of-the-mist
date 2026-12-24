// -- Local Imports --
import { FEATURES } from '@features';
import { isPeriodicSweepWarranted, runSweep } from '@/lib/assets/assetGarbageCollector';
import { isPeriodicKeptFileSweepWarranted, runKeptFileSweep } from '@/lib/keptFiles/keptFileGarbageCollector';

// -- Type Imports --
import type { DataSweep } from './feature';

/**
 * Every sweep of stored files this build runs, in order: the images, the files kept as is, then what its
 * features store. The files of an absent feature are never swept, since nothing here can tell which of them
 * are still used.
 */
export const SWEEPS: readonly DataSweep[] = [
   { isWarranted: isPeriodicSweepWarranted, run: runSweep },
   { isWarranted: isPeriodicKeptFileSweepWarranted, run: runKeptFileSweep },
   ...FEATURES.flatMap(({ sweeps = [] }) => sweeps),
];
