// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { normalizeRegionTarget } from './regionTarget';

// -- Type Imports --
import type { MapPin, MapRegion } from '@/lib/types/map';

/*
 * The whole-table reads of what is placed on maps, for the asset GC's cover-reference scan. Apart from the
 * region and pin repositories because the image sweep needs them in a build without maps too.
 */

/** Lists EVERY region. Reads the whole table (rare path). */
export async function listAllRegions(): Promise<MapRegion[]> {
   return (await db.mapRegions.toArray()).map(normalizeRegionTarget);
}

/** Lists EVERY pin. Reads the whole table (rare path). */
export function listAllPins(): Promise<MapPin[]> {
   return db.mapPins.toArray();
}
