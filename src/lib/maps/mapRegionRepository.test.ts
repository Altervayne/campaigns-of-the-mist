// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createRegionWithChild, getRegion, getRegionByChild, listRegions } from './mapRegionRepository';
import { normalizeRegionTarget } from './regionTarget';

// -- Type Imports --
import type { MapRegion } from '@/lib/types/map';

/*
 * The region repository against fake-indexeddb, focused on the region->target union: the forever read-time
 * backfill that upgrades a legacy `{ childMapId }` row, and the owned-only child lookup (a link never owns a
 * child). Legacy and link rows are written raw (a cast) since no writer produces them yet.
 */

const SHAPE = { kind: 'rect' } as const;
const TRANSFORM = { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 };

/** A pre-union stored row: a bare `childMapId`, no `target`. */
function legacyRow(id: string, parentMapId: string, childMapId: string): MapRegion {
   return { id, parentMapId, childMapId, shape: SHAPE, transform: TRANSFORM, label: id, createdAt: 0, updatedAt: 0 } as unknown as MapRegion;
}

beforeEach(async () => {
   await Promise.all([drawerDatabase.maps.clear(), drawerDatabase.mapRegions.clear()]);
});

describe('normalizeRegionTarget', () => {
   it('upgrades a legacy row (bare childMapId) to an owned target', () => {
      const out = normalizeRegionTarget(legacyRow('r', 'p', 'c'));
      expect(out.target).toEqual({ kind: 'owned', childMapId: 'c' });
      expect((out as MapRegion & { childMapId?: string }).childMapId).toBeUndefined();
   });

   it('leaves an already-migrated owned row untouched', () => {
      const owned: MapRegion = { id: 'r', parentMapId: 'p', target: { kind: 'owned', childMapId: 'c' }, shape: SHAPE, transform: TRANSFORM, label: '', createdAt: 0, updatedAt: 0 };
      expect(normalizeRegionTarget(owned)).toEqual(owned);
   });

   it('round-trips a link row without inventing a childMapId', () => {
      const link: MapRegion = { id: 'r', parentMapId: 'p', target: { kind: 'link', mapId: 's' }, shape: SHAPE, transform: TRANSFORM, label: '', createdAt: 0, updatedAt: 0 };
      const out = normalizeRegionTarget(link);
      expect(out.target).toEqual({ kind: 'link', mapId: 's' });
      expect((out as MapRegion & { childMapId?: string }).childMapId).toBeUndefined();
   });
});

describe('region reads over the union', () => {
   it('createRegionWithChild stores an owned target and reads it back', async () => {
      const { region, child } = await createRegionWithChild('p', SHAPE, TRANSFORM, 'Duchy');
      expect(region.target).toEqual({ kind: 'owned', childMapId: child.id });
      const [listed] = await listRegions('p');
      expect(listed.target).toEqual({ kind: 'owned', childMapId: child.id });
   });

   it('backfills a legacy row on read', async () => {
      await drawerDatabase.mapRegions.add(legacyRow('r', 'p', 'c'));
      expect((await getRegion('r'))?.target).toEqual({ kind: 'owned', childMapId: 'c' });
      expect((await listRegions('p'))[0].target).toEqual({ kind: 'owned', childMapId: 'c' });
   });

   it('getRegionByChild returns the owning region and skips a link to the same id', async () => {
      await drawerDatabase.mapRegions.bulkAdd([
        legacyRow('owner', 'p', 'target-map'),
        { id: 'linker', parentMapId: 'p2', target: { kind: 'link', mapId: 'target-map' }, shape: SHAPE, transform: TRANSFORM, label: '', createdAt: 0, updatedAt: 0 } as MapRegion,
      ]);
      const found = await getRegionByChild('target-map');
      expect(found?.id).toBe('owner');
      expect(found?.target).toEqual({ kind: 'owned', childMapId: 'target-map' });
   });
});
