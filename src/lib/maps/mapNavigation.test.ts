// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { ascendTo, descend, parentIndex, renameTrailNode, rootNav } from './mapNavigation';

// -- Type Imports --
import type { MapNode } from '@/lib/types/map';

/*
 * The tree-traversal marker, pinned. Descending appends; ascending truncates; the current node always
 * equals the last trail entry.
 */

function node(id: string, name: string): MapNode {
   return { id, parentMapId: null, name, imageAssetHash: null, dims: null, tileset: null, viewport: null, order: 0, createdAt: 0, updatedAt: 0 };
}

describe('map navigation', () => {
   it('starts a trail at the root', () => {
      const nav = rootNav(node('root', 'Kingdom'));
      expect(nav.trail).toEqual([{ id: 'root', name: 'Kingdom' }]);
      expect(nav.currentNodeId).toBe('root');
      expect(parentIndex(nav)).toBeNull();
   });

   it('descends and ascends, keeping current on the last entry', () => {
      let nav = rootNav(node('root', 'Kingdom'));
      nav = descend(nav, { id: 'duchy', name: 'Duchy' });
      nav = descend(nav, { id: 'town', name: 'Riverport' });
      expect(nav.trail.map((n) => n.id)).toEqual(['root', 'duchy', 'town']);
      expect(nav.currentNodeId).toBe('town');
      expect(parentIndex(nav)).toBe(1);

      const up = ascendTo(nav, 1);
      expect(up.trail.map((n) => n.id)).toEqual(['root', 'duchy']);
      expect(up.currentNodeId).toBe('duchy');
   });

   it('ignores an out-of-range ascend', () => {
      const nav = descend(rootNav(node('root', 'Kingdom')), { id: 'child', name: 'Child' });
      expect(ascendTo(nav, 5)).toBe(nav);
      expect(ascendTo(nav, -1)).toBe(nav);
   });

   it('patches a descended crumb name once the child loads', () => {
      let nav = descend(rootNav(node('root', 'Kingdom')), { id: 'child', name: '' });
      nav = renameTrailNode(nav, 'child', 'Riverport');
      expect(nav.trail[1].name).toBe('Riverport');
   });
});
