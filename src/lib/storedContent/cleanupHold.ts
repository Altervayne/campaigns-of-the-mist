// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';

// -- Type Imports --
import type { DrawerMetaRecord } from '@/lib/drawer/drawerRecords';
import type { StoredReferences } from './classifyStoredContent';

/*
 * Why a sweep deleted nothing: something stored cannot be read by this build and does not name its files, so no
 * file can be called unused. Every sweep reads the same content, so they are all held or none is.
 */

/** How many of the unreadable items are named. */
const NAMED_ITEMS = 3;

export interface CleanupHold {
   /** How many items cannot be read. */
   count: number;
   /** The names of the first ones, or of the boards and sheets that hold them. */
   names: string[];
   /** How many items `names` leaves out. */
   others: number;
}

/** The hold `references` puts on every sweep, or null when all of it can be read. */
export function findCleanupHold({ unreadable }: StoredReferences): CleanupHold | null {
   if (unreadable.size === 0) return null;
   const owners = [...unreadable.values()];
   const names = [...new Set(owners.filter((name) => typeof name === 'string' && name.trim()))].slice(0, NAMED_ITEMS);
   return { count: owners.length, names, others: owners.filter((name) => !names.includes(name)).length };
}

const SWEEP_ROWS: DrawerMetaRecord['key'][] = ['assetsLastSwept', 'pdfAssetsLastSwept', 'mapAssetsLastSwept', 'mapTilesLastSwept', 'keptFilesLastSwept'];

/**
 * The hold the latest sweep ended on, or null. A periodic tick may run only some of the sweeps, so the most
 * recent of the rows is the one that counts. Rows written before holds existed have none.
 */
export async function readCleanupHold(): Promise<CleanupHold | null> {
   const rows = await db.meta.bulkGet(SWEEP_ROWS);
   const sweeps = rows.flatMap((row) => (row ? [row.value as { at: number; held?: CleanupHold }] : []));
   if (sweeps.length === 0) return null;
   return sweeps.reduce((latest, sweep) => (sweep.at > latest.at ? sweep : latest)).held ?? null;
}
