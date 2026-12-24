// -- Type Imports --
import type { MapRegion } from '@/lib/types/map';

/** A stored region row, possibly still in the legacy pre-union shape (a bare `childMapId`, no `target`). */
export type StoredRegion = MapRegion & { childMapId?: string };

/**
 * Upgrades a legacy region row (`{ childMapId }`, no `target`) to the union in place, on read. Every
 * pre-union region owned its child, so the bare pointer becomes an owned target. An already-migrated row is
 * returned untouched. Map rows are live IndexedDB (not the localStorage migration), so this runs forever at
 * the read boundary rather than as a one-shot upgrade.
 */
export function normalizeRegionTarget(row: StoredRegion): MapRegion {
   if (row.target) return row;
   const { childMapId, ...rest } = row;
   return { ...rest, target: { kind: 'owned', childMapId: childMapId! } };
}
