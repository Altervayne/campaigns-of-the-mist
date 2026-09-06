// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createMap } from './mapRepository';
import { createRegionWithChild, setRegionTarget } from './mapRegionRepository';
import { evaluateLinkCandidates, wouldLinkCycle } from './mapCycle';

// -- Type Imports --
import type { RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * Cycle prevention over the two-edge descent graph (owned + link). Link edges are wired directly with
 * `setRegionTarget` so these tests exercise `wouldLinkCycle` on its own, without routing through the link op that
 * calls it. Covers the trivial self-link, a direct link back, a multi-hop link chain, a legit sibling, and the
 * picker evaluator flagging every root with its reason.
 */

const SHAPE: RegionShape = { kind: 'rect' };
const xf = (x: number, y: number, w: number, h: number): RegionTransform => ({ x, y, scaleX: w, scaleY: h, rotation: 0 });

beforeEach(async () => {
   await Promise.all([
      drawerDatabase.maps.clear(),
      drawerDatabase.mapRegions.clear(),
      drawerDatabase.mapPins.clear(),
   ]);
});

describe('wouldLinkCycle', () => {
   it('flags the trivial self-link', async () => {
      const r1 = await createMap({ name: 'R1' });
      expect(await wouldLinkCycle(r1.id, r1.id)).toBe(true);
   });

   it('flags a candidate that links straight back into the host tree', async () => {
      const r1 = await createMap({ name: 'R1' });
      const s = await createMap({ name: 'S' });
      const { region } = await createRegionWithChild(s.id, SHAPE, xf(10, 10, 20, 20), 'back');
      await setRegionTarget(region.id, { kind: 'link', mapId: r1.id });

      expect(await wouldLinkCycle(r1.id, s.id)).toBe(true);
   });

   it('flags a candidate that reaches the host over a multi-hop link chain', async () => {
      const r1 = await createMap({ name: 'R1' });
      const s1 = await createMap({ name: 'S1' });
      const s2 = await createMap({ name: 'S2' });
      const { region: reg1 } = await createRegionWithChild(s1.id, SHAPE, xf(10, 10, 20, 20), 'to s2');
      const { region: reg2 } = await createRegionWithChild(s2.id, SHAPE, xf(10, 10, 20, 20), 'to r1');
      await setRegionTarget(reg1.id, { kind: 'link', mapId: s2.id });
      await setRegionTarget(reg2.id, { kind: 'link', mapId: r1.id });

      expect(await wouldLinkCycle(r1.id, s1.id)).toBe(true);
   });

   it('allows a legit sibling with no path back to the host', async () => {
      const r1 = await createMap({ name: 'R1' });
      const s = await createMap({ name: 'S' });
      await createRegionWithChild(s.id, SHAPE, xf(10, 10, 20, 20), 'inner'); // an owned child, no link back

      expect(await wouldLinkCycle(r1.id, s.id)).toBe(false);
   });
});

describe('evaluateLinkCandidates', () => {
   it('returns every root, flagging self and cycle with reasons and leaving a sibling valid', async () => {
      const host = await createMap({ name: 'Host' });
      const cyclic = await createMap({ name: 'Cyclic' });
      const sibling = await createMap({ name: 'Sibling' });
      const { region } = await createRegionWithChild(cyclic.id, SHAPE, xf(10, 10, 20, 20), 'back');
      await setRegionTarget(region.id, { kind: 'link', mapId: host.id });

      const byId = new Map((await evaluateLinkCandidates(host.id)).map((c) => [c.mapId, c]));

      expect(byId.size).toBe(3); // never a pre-filtered list; every root is present
      expect(byId.get(host.id)).toMatchObject({ invalid: true, reason: 'self' });
      expect(byId.get(cyclic.id)).toMatchObject({ invalid: true, reason: 'cycle' });
      expect(byId.get(sibling.id)).toMatchObject({ invalid: false });
      expect(byId.get(sibling.id)?.reason).toBeUndefined();
   });
});
