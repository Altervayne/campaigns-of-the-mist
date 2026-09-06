// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { pointsAABB, selectionAnchorWorld } from './mapSelectionAnchor';

// -- Type Imports --
import type { MapMeasurement, MapPath, MapPoi, MapQuickPin, MapRegion } from '@/lib/types/map';

/*
 * The selection anchor, pinned - especially the degenerate fallbacks that must never emit NaN: a point-only
 * path/measurement collapses to that point, a zero-area region falls back to a point at its centroid.
 */

const path = (points: number[]): MapPath => ({ id: 'p', points, smoothness: 0, lineStyle: 'solid', width: 3 });
const measurement = (points: number[]): MapMeasurement => ({ id: 'm', kind: 'ruler', points });
const poi = (x: number, y: number): MapPoi => ({ kind: 'poi', id: 'poi', mapId: 'map', x, y, order: 0, createdAt: 0, updatedAt: 0, name: 'X' });
const quick = (x: number, y: number): MapQuickPin => ({ kind: 'quick', id: 'q', mapId: 'map', x, y, order: 0, createdAt: 0, updatedAt: 0, legendKey: 'k' });

describe('pointsAABB', () => {
   it('bounds a normal flat coord array', () => {
      expect(pointsAABB([10, 20, 40, 60])).toEqual({ x: 10, y: 20, width: 30, height: 40 });
   });

   it('collapses a single point to a zero box at that point', () => {
      expect(pointsAABB([15, 25])).toEqual({ x: 15, y: 25, width: 0, height: 0 });
   });

   it('yields a zero box at the origin for an empty array (no NaN)', () => {
      expect(pointsAABB([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
   });
});

describe('selectionAnchorWorld', () => {
   it('anchors a path to its points AABB', () => {
      expect(selectionAnchorWorld({ path: path([0, 0, 100, 50]) })).toEqual({ kind: 'path', aabb: { x: 0, y: 0, width: 100, height: 50 } });
   });

   it('anchors a degenerate (single-point) measurement to that vertex without NaN', () => {
      const anchor = selectionAnchorWorld({ measurement: measurement([30, 40]) });
      expect(anchor).toEqual({ kind: 'measurement', aabb: { x: 30, y: 40, width: 0, height: 0 } });
   });

   it('distinguishes a quick stamp from a POI and widens the pin point by the marker radius', () => {
      expect(selectionAnchorWorld({ pin: poi(50, 60) })?.kind).toBe('poi');
      const anchor = selectionAnchorWorld({ pin: quick(50, 60) });
      expect(anchor?.kind).toBe('quick');
      // Point widened symmetrically: center stays on the pin.
      expect(anchor && anchor.aabb.x + anchor.aabb.width / 2).toBe(50);
      expect(anchor && anchor.aabb.y + anchor.aabb.height / 2).toBe(60);
   });

   it('falls back to a zero box at the centroid for a zero-area region (no NaN)', () => {
      // A rect scaled to zero has no extent; the anchor must still be a finite point.
      const region: MapRegion = {
         id: 'r', parentMapId: 'p', target: { kind: 'owned', childMapId: 'c' }, shape: { kind: 'rect' },
         transform: { x: 200, y: 120, scaleX: 0, scaleY: 0, rotation: 0 }, label: '', createdAt: 0, updatedAt: 0,
      };
      const anchor = selectionAnchorWorld({ region });
      expect(anchor?.kind).toBe('region');
      expect(anchor?.aabb).toEqual({ x: 200, y: 120, width: 0, height: 0 });
   });

   it('returns null when nothing is selected', () => {
      expect(selectionAnchorWorld({})).toBeNull();
   });
});
