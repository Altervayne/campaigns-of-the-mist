// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { minimapBox, minimapPointToWorld, minimapViewportRect } from './mapMinimap';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';

/*
 * The minimap module: the box preserves the source aspect ratio on the long edge, the view rectangle projects
 * the visible world rect into the box and clamps to its bounds, and a picked box point round-trips to world.
 */

describe('minimapBox', () => {
   it('fits the long edge and preserves aspect for a landscape source', () => {
      const box = minimapBox({ width: 2000, height: 1000 }, 160);
      expect(box.width).toBe(160);
      expect(box.height).toBe(80);
   });

   it('fits the long edge and preserves aspect for a portrait source', () => {
      const box = minimapBox({ width: 1000, height: 2000 }, 160);
      expect(box.height).toBe(160);
      expect(box.width).toBe(80);
   });

   it('returns a square box for a square source', () => {
      const box = minimapBox({ width: 500, height: 500 }, 160);
      expect(box).toEqual({ width: 160, height: 160 });
   });

   it('never divides by zero on a degenerate source', () => {
      expect(minimapBox({ width: 0, height: 0 }, 160)).toEqual({ width: 160, height: 160 });
   });
});

describe('minimapViewportRect', () => {
   const dims = { width: 1000, height: 1000 };
   const box = minimapBox(dims, 100); // 100x100, scale 0.1

   it('projects a centered, zoomed-in view to the box center', () => {
      // A 200x200 clip at zoom 1 whose top-left maps to world 400 (x = -400) spans world (400..600),
      // centered on the image center (500,500): box rect (40..60), 20x20 in the 100x100 box.
      const viewport: Viewport = { x: -400, y: -400, zoom: 1 };
      const rect = minimapViewportRect(dims, viewport, { width: 200, height: 200 }, box);
      expect(rect.left).toBeCloseTo(40);
      expect(rect.top).toBeCloseTo(40);
      expect(rect.width).toBeCloseTo(20);
      expect(rect.height).toBeCloseTo(20);
   });

   it('clamps a view wider than the image to the full box', () => {
      // Zoomed far out so the whole image (and beyond) is visible.
      const viewport: Viewport = { x: 0, y: 0, zoom: 0.05 };
      const rect = minimapViewportRect(dims, viewport, { width: 800, height: 800 }, box);
      expect(rect.left).toBe(0);
      expect(rect.top).toBe(0);
      expect(rect.width).toBe(box.width);
      expect(rect.height).toBe(box.height);
   });

   it('clamps a partially off-image view to the box edge', () => {
      // Camera panned so the visible world starts left of the image (negative world-left).
      const viewport: Viewport = { x: 100, y: 100, zoom: 1 };
      const rect = minimapViewportRect(dims, viewport, { width: 200, height: 200 }, box);
      expect(rect.left).toBe(0);
      expect(rect.top).toBe(0);
      // world rect: (-100..100) -> box (0..10) after clamp.
      expect(rect.width).toBeCloseTo(10);
      expect(rect.height).toBeCloseTo(10);
   });

   it('returns the full box for a degenerate zoom', () => {
      const rect = minimapViewportRect(dims, { x: 0, y: 0, zoom: 0 }, { width: 200, height: 200 }, box);
      expect(rect).toEqual({ left: 0, top: 0, width: box.width, height: box.height });
   });
});

describe('minimapPointToWorld', () => {
   const dims = { width: 1000, height: 800 };
   const box = minimapBox(dims, 100); // 100x80

   it('maps the box center to the image center', () => {
      expect(minimapPointToWorld(dims, box, 50, 40)).toEqual({ x: 500, y: 400 });
   });

   it('maps corners to image corners', () => {
      expect(minimapPointToWorld(dims, box, 0, 0)).toEqual({ x: 0, y: 0 });
      expect(minimapPointToWorld(dims, box, 100, 80)).toEqual({ x: 1000, y: 800 });
   });

   it('clamps a point outside the box to the image bounds', () => {
      expect(minimapPointToWorld(dims, box, -20, 200)).toEqual({ x: 0, y: 800 });
   });
});
