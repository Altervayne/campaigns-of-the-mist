// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { EMPTY_NAV, ascendTo, descend, displayedRootId, parentIndex, renameTrailNode, rootNav } from './mapNavigation';

// -- Type Imports --
import type { MapNode } from '@/lib/types/map';

/*
 * The tree-traversal marker, pinned. Descending appends; ascending truncates; the current node always
 * equals the last trail entry. Each hop carries its lineage root: an owned descent inherits the parent's,
 * a link crossing becomes its own root.
 */

function node(id: string, name: string): MapNode {
   return { id, parentMapId: null, name, imageAssetHash: null, dims: null, tileset: null, viewport: null, order: 0, createdAt: 0, updatedAt: 0 };
}

describe('map navigation', () => {
   it('starts a trail at the root, which is its own lineage root', () => {
      const nav = rootNav(node('root', 'Kingdom'));
      expect(nav.trail).toEqual([{ id: 'root', name: 'Kingdom', lineageRootId: 'root' }]);
      expect(nav.currentNodeId).toBe('root');
      expect(parentIndex(nav)).toBeNull();
   });

   it('descends and ascends, keeping current on the last entry', () => {
      let nav = rootNav(node('root', 'Kingdom'));
      nav = descend(nav, { id: 'duchy', name: 'Duchy', lineageRootId: 'root' });
      nav = descend(nav, { id: 'town', name: 'Riverport', lineageRootId: 'root' });
      expect(nav.trail.map((n) => n.id)).toEqual(['root', 'duchy', 'town']);
      expect(nav.currentNodeId).toBe('town');
      expect(parentIndex(nav)).toBe(1);

      const up = ascendTo(nav, 1);
      expect(up.trail.map((n) => n.id)).toEqual(['root', 'duchy']);
      expect(up.currentNodeId).toBe('duchy');
   });

   it('an owned descent inherits the parent hop lineage root', () => {
      const root = rootNav(node('root', 'Kingdom'));
      const parent = root.trail[root.trail.length - 1];
      const nav = descend(root, { id: 'duchy', name: 'Duchy', lineageRootId: parent.lineageRootId });
      expect(nav.trail[1].lineageRootId).toBe('root');
      expect(nav.trail[1].arrivedViaLinkRegionId).toBeUndefined();
   });

   it('a link crossing carries its own root and the crossing region', () => {
      const nav = descend(rootNav(node('root', 'Kingdom')), { id: 'linked', name: 'Ruins', lineageRootId: 'linked', arrivedViaLinkRegionId: 'region-1' });
      expect(nav.trail[1].lineageRootId).toBe('linked');
      expect(nav.trail[1].arrivedViaLinkRegionId).toBe('region-1');
   });

   it('ignores an out-of-range ascend', () => {
      const nav = descend(rootNav(node('root', 'Kingdom')), { id: 'child', name: 'Child', lineageRootId: 'root' });
      expect(ascendTo(nav, 5)).toBe(nav);
      expect(ascendTo(nav, -1)).toBe(nav);
   });

   it('patches a descended crumb name once the child loads', () => {
      let nav = descend(rootNav(node('root', 'Kingdom')), { id: 'child', name: '', lineageRootId: 'root' });
      nav = renameTrailNode(nav, 'child', 'Riverport');
      expect(nav.trail[1].name).toBe('Riverport');
   });

   describe('displayedRootId', () => {
      it('is null on the empty marker', () => {
         expect(displayedRootId(EMPTY_NAV)).toBeNull();
      });

      it('is the tab root through an owned descent', () => {
         let nav = rootNav(node('root', 'Kingdom'));
         expect(displayedRootId(nav)).toBe('root');
         nav = descend(nav, { id: 'duchy', name: 'Duchy', lineageRootId: 'root' });
         expect(displayedRootId(nav)).toBe('root');
      });

      it('follows the last hop across a link crossing', () => {
         let nav = descend(rootNav(node('root', 'Kingdom')), { id: 'linked', name: 'Ruins', lineageRootId: 'linked' });
         expect(displayedRootId(nav)).toBe('linked');
         nav = ascendTo(nav, 0);
         expect(displayedRootId(nav)).toBe('root');
      });
   });
});
