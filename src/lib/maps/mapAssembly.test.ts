// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { assemblyBounds, fitViewportToBounds, layerAABB, layerBox, rotatedRectAABB } from './mapAssembly';

// -- Type Imports --
import type { AssemblyImage } from '@/lib/types/map';

/*
 * The assembly geometry: a layer's world box scales its natural dims, a rotated layer reports the AABB of
 * the turned rectangle, and the assembly bounds union every layer so the bake can size + translate the
 * composite. The camera frames those bounds centered in the clip.
 */

/** A layer with sensible defaults, overridable per test. */
function layer(patch: Partial<AssemblyImage>): AssemblyImage {
   return { id: 'l', assetHash: 'h', dims: { width: 100, height: 100 }, x: 0, y: 0, scale: 1, rotation: 0, z: 0, ...patch };
}

describe('mapAssembly', () => {
   it('sizes a layer box by natural dims times scale', () => {
      expect(layerBox(layer({ x: 10, y: 20, dims: { width: 200, height: 80 }, scale: 1.5 }))).toEqual({
         x: 10,
         y: 20,
         width: 300,
         height: 120,
      });
   });

   it('leaves an unrotated rect as its own AABB', () => {
      expect(rotatedRectAABB(5, 5, 40, 20, 0)).toEqual({ x: 5, y: 5, width: 40, height: 20 });
   });

   it('turns a square 45deg into a larger AABB about the same center', () => {
      // A 100x100 box centered at (50,50) turned 45deg spans 100*sqrt(2) on each side, still centered.
      const aabb = rotatedRectAABB(0, 0, 100, 100, 45);
      const diagonal = 100 * Math.SQRT2;
      expect(aabb.width).toBeCloseTo(diagonal);
      expect(aabb.height).toBeCloseTo(diagonal);
      expect(aabb.x + aabb.width / 2).toBeCloseTo(50);
      expect(aabb.y + aabb.height / 2).toBeCloseTo(50);
   });

   it('quarter-turns a non-square rect to swap its extents', () => {
      const aabb = rotatedRectAABB(0, 0, 200, 100, 90);
      expect(aabb.width).toBeCloseTo(100);
      expect(aabb.height).toBeCloseTo(200);
      expect(aabb.x + aabb.width / 2).toBeCloseTo(100);
      expect(aabb.y + aabb.height / 2).toBeCloseTo(50);
   });

   it('folds rotation into a layer AABB', () => {
      const aabb = layerAABB(layer({ x: 0, y: 0, dims: { width: 100, height: 100 }, scale: 2, rotation: 90 }));
      // 100x100 at scale 2 = 200x200; a square turned 90deg is unchanged.
      expect(aabb).toEqual({ x: 0, y: 0, width: 200, height: 200 });
   });

   it('returns null bounds for an empty assembly', () => {
      expect(assemblyBounds([])).toBeNull();
   });

   it('unions scaled and offset layers into one bounds', () => {
      const images = [
         layer({ id: 'a', x: 0, y: 0, dims: { width: 100, height: 100 }, scale: 1 }), // 0..100
         layer({ id: 'b', x: 150, y: 50, dims: { width: 100, height: 100 }, scale: 2 }), // 150..350 x, 50..250 y
         layer({ id: 'c', x: -40, y: -30, dims: { width: 20, height: 20 }, scale: 1 }), // -40..-20
      ];
      expect(assemblyBounds(images)).toEqual({ x: -40, y: -30, width: 390, height: 280 });
   });

   it('translates the bake origin: bounds top-left is the composite origin', () => {
      // A single offset layer: the composite spans exactly the layer, and its top-left is the bounds origin.
      const bounds = assemblyBounds([layer({ x: 300, y: 200, dims: { width: 128, height: 64 }, scale: 1 })])!;
      expect(bounds).toEqual({ x: 300, y: 200, width: 128, height: 64 });
   });

   it('frames bounds centered in the clip', () => {
      // 200x100 bounds at origin in a 1000x1000 clip (padding 48): zoom fits the wide axis, then centers.
      const bounds = { x: 0, y: 0, width: 200, height: 100 };
      const vp = fitViewportToBounds(bounds, { width: 1000, height: 1000 }, 48);
      // Zoom = min((1000-96)/200, (1000-96)/100) = 904/200 = 4.52.
      expect(vp.zoom).toBeCloseTo(4.52);
      // Center of bounds (100,50) lands at clip center (500,500).
      expect(vp.x + 100 * vp.zoom).toBeCloseTo(500);
      expect(vp.y + 50 * vp.zoom).toBeCloseTo(500);
   });

   it('returns the origin viewport for a zero clip or degenerate bounds', () => {
      expect(fitViewportToBounds({ x: 0, y: 0, width: 200, height: 100 }, { width: 0, height: 0 })).toEqual({ x: 0, y: 0, zoom: 1 });
      expect(fitViewportToBounds({ x: 0, y: 0, width: 0, height: 0 }, { width: 500, height: 500 })).toEqual({ x: 0, y: 0, zoom: 1 });
   });
});
