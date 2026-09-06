// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import {
   applyBoxToTransform,
   regionOrientedBox,
   rotateBoxAboutCenter,
   scaleBoxFromHandle,
   scaleHandleAnchorsWorld,
   type OrientedBox,
} from './regionTransform';

// -- Type Imports --
import type { MapRegion, RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * The region gizmo math. The cursor wiring (the drag hook) is verified by hand; these lock the box each grip
 * drag produces (opposite side pinned, aspect lock, min-size floor), the rotate-about-center snap, and the
 * box <-> transform round-trip for a parametric kind AND a point kind (so the reserved kinds inherit the gizmo).
 */

function region(shape: RegionShape, transform: RegionTransform): MapRegion {
   return { id: 'r', parentMapId: 'p', target: { kind: 'owned', childMapId: 'c' }, shape, transform, label: '', createdAt: 0, updatedAt: 0 };
}
const RECT: RegionShape = { kind: 'rect' };
const xf = (x: number, y: number, scaleX: number, scaleY: number, rotation = 0): RegionTransform => ({ x, y, scaleX, scaleY, rotation });
const box = (cx: number, cy: number, halfW: number, halfH: number, rotation = 0): OrientedBox => ({ cx, cy, halfW, halfH, rotation });

describe('regionOrientedBox / applyBoxToTransform - parametric (rect)', () => {
   it('rect box is centered at the origin with half-extents scaleX/2, scaleY/2', () => {
      const b = regionOrientedBox(region(RECT, xf(100, 100, 200, 100)));
      expect(b).toEqual({ cx: 100, cy: 100, halfW: 100, halfH: 50, rotation: 0 });
   });

   it('round-trips a box back to a transform (scale carries the size)', () => {
      const t = applyBoxToTransform(region(RECT, xf(0, 0, 200, 100, 30)), box(120, 80, 100, 25, 30));
      expect(t.x).toBeCloseTo(120);
      expect(t.y).toBeCloseTo(80);
      expect(t.scaleX).toBeCloseTo(200);
      expect(t.scaleY).toBeCloseTo(50);
      expect(t.rotation).toBeCloseTo(30);
   });
});

describe('regionOrientedBox / applyBoxToTransform - point kind inherits the gizmo', () => {
   // A unit triangle authored at scale 1: its local AABB is x[-0.5,0.5], y[-0.5,0.5], center (0,0).
   const tri: RegionShape = { kind: 'polygon', points: [{ x: 0, y: -0.5 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 }] };

   it('box comes from the points AABB times the transform scale', () => {
      const b = regionOrientedBox(region(tri, xf(10, 20, 100, 100)));
      expect(b).toEqual({ cx: 10, cy: 20, halfW: 50, halfH: 50, rotation: 0 });
   });

   it('scaling folds back into the transform without rewriting the points', () => {
      const r = region(tri, xf(0, 0, 100, 100));
      const grown = scaleBoxFromHandle(regionOrientedBox(r), 'se', { x: 50, y: 50 }, { x: 150, y: 50 }, { shiftKey: false });
      const t = applyBoxToTransform(r, grown);
      // The se corner moved +100 in x: full width 100 -> 200, so scaleX doubles; scaleY unchanged.
      expect(t.scaleX).toBeCloseTo(200);
      expect(t.scaleY).toBeCloseTo(100);
   });
});

describe('scaleBoxFromHandle - corner', () => {
   it('scales both axes and pins the opposite corner', () => {
      // se corner of a 200x100 box centered at (100,100): nw corner (0,50) must stay put.
      const b = box(100, 100, 100, 50);
      const next = scaleBoxFromHandle(b, 'se', { x: 200, y: 150 }, { x: 300, y: 250 }, { shiftKey: false });
      // Pinned nw corner:
      expect(next.cx - next.halfW).toBeCloseTo(0);
      expect(next.cy - next.halfH).toBeCloseTo(50);
      // se corner tracked the pointer:
      expect(next.cx + next.halfW).toBeCloseTo(300);
      expect(next.cy + next.halfH).toBeCloseTo(250);
   });

   it('Shift locks the aspect to the larger factor', () => {
      const b = box(0, 0, 100, 50);
      // Drag se by (+100, +10): x factor 1.5, y factor 1.1 -> both lift to 1.5.
      const next = scaleBoxFromHandle(b, 'se', { x: 100, y: 50 }, { x: 200, y: 60 }, { shiftKey: true });
      expect(next.halfW).toBeCloseTo(150);
      expect(next.halfH).toBeCloseTo(75);
   });

   it('floors the half-extent so a region can never collapse to zero', () => {
      const b = box(0, 0, 100, 50);
      // Drag se far past the nw pivot: both half-extents clamp to the minimum, pivot still pinned.
      const next = scaleBoxFromHandle(b, 'se', { x: 100, y: 50 }, { x: -400, y: -400 }, { shiftKey: false });
      expect(next.halfW).toBeGreaterThan(0);
      expect(next.halfH).toBeGreaterThan(0);
      expect(next.cx - next.halfW).toBeCloseTo(-100); // nw pivot stays fixed even at the floor
      expect(next.cy - next.halfH).toBeCloseTo(-50);
   });
});

describe('scaleBoxFromHandle - edge', () => {
   it('scales one axis only, pinning the opposite edge and leaving the other axis', () => {
      const b = box(100, 100, 100, 50);
      const next = scaleBoxFromHandle(b, 'e', { x: 200, y: 100 }, { x: 100, y: 100 }, { shiftKey: false });
      expect(next.halfW).toBeCloseTo(50); // east edge pulled in by 100 -> width halves
      expect(next.halfH).toBeCloseTo(50); // y untouched
      expect(next.cx - next.halfW).toBeCloseTo(0); // west edge pinned
   });
});

describe('scaleBoxFromHandle - rotated frame', () => {
   it('folds the world delta into the box axes (a 90deg box swaps which world axis a grip grows)', () => {
      // 90deg box: its local +x axis points along world +y. Dragging the e grip in world +y grows halfW.
      const b = box(0, 0, 100, 50, 90);
      const next = scaleBoxFromHandle(b, 'e', { x: 0, y: 100 }, { x: 0, y: 200 }, { shiftKey: false });
      expect(next.halfW).toBeCloseTo(150); // +100 world-y == +100 along the box's local x
      expect(next.halfH).toBeCloseTo(50);
   });
});

describe('rotateBoxAboutCenter', () => {
   it('rotates about the center by the pointer travel, center fixed', () => {
      const b = box(50, 25, 100, 50, 0);
      // Grab at 0deg (east of center), drag to 90deg (south): +90.
      const next = rotateBoxAboutCenter(b, { x: 150, y: 25 }, { x: 50, y: 125 }, { shiftKey: false });
      expect(next.cx).toBeCloseTo(50);
      expect(next.cy).toBeCloseTo(25);
      expect(next.rotation).toBeCloseTo(90);
   });

   it('Shift snaps the resulting angle to 15deg increments', () => {
      const b = box(50, 25, 100, 50, 0);
      const at20 = { x: 50 + 10 * Math.cos((20 * Math.PI) / 180), y: 25 + 10 * Math.sin((20 * Math.PI) / 180) };
      const next = rotateBoxAboutCenter(b, { x: 60, y: 25 }, at20, { shiftKey: true });
      expect(next.rotation).toBeCloseTo(15);
   });

   it('normalizes the angle into [0, 360)', () => {
      const b = box(0, 0, 10, 10, 350);
      // Grab east, drag to ~south (+90) -> 440 wraps to 80.
      const next = rotateBoxAboutCenter(b, { x: 10, y: 0 }, { x: 0, y: 10 }, { shiftKey: false });
      expect(next.rotation).toBeCloseTo(80);
   });
});

describe('scaleHandleAnchorsWorld', () => {
   it('places the eight grips on an axis-aligned box', () => {
      const a = scaleHandleAnchorsWorld(box(100, 100, 100, 50));
      expect(a.nw).toEqual({ x: 0, y: 50 });
      expect(a.se).toEqual({ x: 200, y: 150 });
      expect(a.n).toEqual({ x: 100, y: 50 });
      expect(a.e).toEqual({ x: 200, y: 100 });
   });
});
