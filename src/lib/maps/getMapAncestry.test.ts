// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createMap, getMapAncestry } from './mapRepository';

/*
 * The deep-link ancestry walk against fake-indexeddb: `getMapAncestry` climbs `parentMapId` to a tree's root so
 * a `cotm://map/<nodeId>` link can find which tab to open and how to descend to the node. Covers a root, a deep
 * chain (root-first order), an absent node, and a broken parent link (a partially-orphaned node still resolves).
 */

beforeEach(async () => {
   await drawerDatabase.maps.clear();
});

describe('getMapAncestry', () => {
   it('returns a lone root as a single-entry trail', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const chain = await getMapAncestry(root.id);
      expect(chain?.map((node) => node.id)).toEqual([root.id]);
   });

   it('walks a deep chain root-first, ending at the node itself', async () => {
      const root = await createMap({ name: 'Kingdom' });
      const duchy = await createMap({ name: 'Duchy', parentMapId: root.id });
      const town = await createMap({ name: 'Riverport', parentMapId: duchy.id });
      const docks = await createMap({ name: 'Docks', parentMapId: town.id });

      const chain = await getMapAncestry(docks.id);
      expect(chain?.map((node) => node.id)).toEqual([root.id, duchy.id, town.id, docks.id]);
      expect(chain?.map((node) => node.name)).toEqual(['Kingdom', 'Duchy', 'Riverport', 'Docks']);
   });

   it('returns null for an absent node', async () => {
      expect(await getMapAncestry('nope')).toBeNull();
   });

   it('stops at a broken parent link, returning what was reached (root-first)', async () => {
      const child = await createMap({ name: 'Orphan child', parentMapId: 'gone-parent' });
      const chain = await getMapAncestry(child.id);
      expect(chain?.map((node) => node.id)).toEqual([child.id]);
   });
});
