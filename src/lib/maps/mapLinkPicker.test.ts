// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createMap } from './mapRepository';
import { createRegionWithChild } from './mapRegionRepository';
import { createPoi, createQuickPin } from './mapPinRepository';
import { loadMapLinkChildren } from './mapLinkPicker';

// -- Type Imports --
import type { RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * The link picker's map-drill loader against fake-indexeddb: it feeds the picker the POIs (targetable as
 * `cotm://map/<nodeId>#<pinId>`) and sub-areas (drill-into child nodes) of one node. Covers an empty node,
 * POIs-only (quick-pin stamps excluded, they carry no link target), and sub-areas.
 */

const SHAPE: RegionShape = { kind: 'rect' };
const TRANSFORM: RegionTransform = { x: 0, y: 0, scaleX: 100, scaleY: 100, rotation: 0 };

beforeEach(async () => {
   await Promise.all([drawerDatabase.maps.clear(), drawerDatabase.mapRegions.clear(), drawerDatabase.mapPins.clear()]);
});

describe('loadMapLinkChildren', () => {
   it('returns empty lists for a bare node', async () => {
      const map = await createMap({ name: 'Kingdom' });
      expect(await loadMapLinkChildren(map.id)).toEqual({ pois: [], areas: [] });
   });

   it('lists POIs but not quick-pin stamps', async () => {
      const map = await createMap({ name: 'Kingdom' });
      const poi = await createPoi({ mapId: map.id, x: 1, y: 2, name: 'Tavern' });
      await createQuickPin({ mapId: map.id, legendKey: 'k1', x: 3, y: 4 });

      const { pois } = await loadMapLinkChildren(map.id);
      expect(pois).toEqual([{ id: poi.id, name: 'Tavern' }]);
   });

   it('lists sub-areas as their child node + label', async () => {
      const map = await createMap({ name: 'Kingdom' });
      const { region, child } = await createRegionWithChild(map.id, SHAPE, TRANSFORM, 'Duchy');

      expect(region.target).toEqual({ kind: 'owned', childMapId: child.id });
      const { areas } = await loadMapLinkChildren(map.id);
      expect(areas).toEqual([{ childMapId: child.id, label: 'Duchy' }]);
   });

   it('surfaces every POI on the node', async () => {
      const map = await createMap({ name: 'Kingdom' });
      const first = await createPoi({ mapId: map.id, x: 0, y: 0, name: 'First' });
      const second = await createPoi({ mapId: map.id, x: 0, y: 0, name: 'Second' });

      const { pois } = await loadMapLinkChildren(map.id);
      expect(pois.map((poi) => poi.id).sort()).toEqual([first.id, second.id].sort());
   });
});
