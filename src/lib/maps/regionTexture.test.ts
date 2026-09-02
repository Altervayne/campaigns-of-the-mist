// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import {
   REGION_PATTERN_TILE_PX,
   REGION_TEXTURE_SCALE_MAX,
   REGION_TEXTURE_SCALE_MIN,
   REGION_TEXTURES,
   REGION_TEXTURE_SCALE_DEFAULT,
   clampTextureScale,
   patternGeometry,
   regionPatternId,
   regionPatternTilePx,
   sliderPosToTextureScale,
   textureNeedsPattern,
   textureScaleToSliderPos,
} from './regionTexture';

// -- Type Imports --
import type { RegionTexture } from '@/lib/types/map';

/*
 * The region texture module: the enum round-trips, pattern geometry exists exactly for the pattern textures,
 * and the pattern-id scheme is deterministic + collision-free across regions, textures, and colours.
 */

describe('regionTexture', () => {
   it('lists every texture once, none first', () => {
      expect(REGION_TEXTURES[0]).toBe('none');
      expect(new Set(REGION_TEXTURES).size).toBe(REGION_TEXTURES.length);
      expect(REGION_TEXTURES).toHaveLength(8);
   });

   it('produces pattern geometry for exactly the pattern textures (not none/solid)', () => {
      for (const texture of REGION_TEXTURES) {
         const geometry = patternGeometry(texture);
         if (texture === 'none' || texture === 'solid') {
            expect(geometry).toBeNull();
            expect(textureNeedsPattern(texture)).toBe(false);
         } else {
            expect(geometry).not.toBeNull();
            expect(textureNeedsPattern(texture)).toBe(true);
            // Every pattern carries at least one primitive (line or dot).
            expect((geometry!.lines.length + geometry!.dots.length)).toBeGreaterThan(0);
         }
      }
   });

   it('treats an absent texture as needing no pattern', () => {
      expect(textureNeedsPattern(undefined)).toBe(false);
   });

   it('keeps pattern-geometry coords within the tile (diagonals overrun the corners for a seamless hatch)', () => {
      // Diagonal hatches intentionally overrun the opposite corners so the tile clips them into a continuous
      // pattern; every coord stays within a quarter-tile of the edge, and dots stay fully inside.
      const PAD = 0.25;
      for (const texture of REGION_TEXTURES) {
         const geometry = patternGeometry(texture);
         if (!geometry) continue;
         for (const line of geometry.lines) {
            for (const v of [line.x1, line.y1, line.x2, line.y2]) {
               expect(v).toBeGreaterThanOrEqual(-PAD);
               expect(v).toBeLessThanOrEqual(1 + PAD);
            }
         }
         for (const dot of geometry.dots) {
            expect(dot.cx).toBeGreaterThanOrEqual(0);
            expect(dot.cx).toBeLessThanOrEqual(1);
            expect(dot.r).toBeGreaterThan(0);
         }
      }
   });

   it('mints deterministic, collision-free pattern ids per region + texture', () => {
      expect(regionPatternId('r1', 'dots', 1)).toBe(regionPatternId('r1', 'dots', 1)); // deterministic
      const ids = new Set<string>();
      const regions = ['r1', 'r2'];
      const textures: RegionTexture[] = ['dots', 'stripes-vertical', 'cross-dots'];
      for (const r of regions) for (const tx of textures) ids.add(regionPatternId(r, tx, 1));
      expect(ids.size).toBe(regions.length * textures.length); // no two collide
      // Two regions with the same texture (different colour on the row) still get distinct ids.
      expect(regionPatternId('r1', 'dots', 1)).not.toBe(regionPatternId('r2', 'dots', 1));
   });

   it('folds the texture scale into the pattern id so different scales never share a def', () => {
      expect(regionPatternId('r1', 'dots', 1)).not.toBe(regionPatternId('r1', 'dots', 2));
      expect(regionPatternId('r1', 'dots', 1)).toContain('s100');
      expect(regionPatternId('r1', 'dots', 2)).toContain('s200');
      // Same quantized scale -> same id (clamped identically).
      expect(regionPatternId('r1', 'dots', 1)).toBe(regionPatternId('r1', 'dots', 1));
   });

   it('scales the pattern tile size by the (clamped) texture scale', () => {
      expect(regionPatternTilePx(1)).toBe(REGION_PATTERN_TILE_PX);
      expect(regionPatternTilePx(2)).toBe(REGION_PATTERN_TILE_PX * 2);
      expect(regionPatternTilePx(0.5)).toBe(REGION_PATTERN_TILE_PX * 0.5);
      expect(regionPatternTilePx(2)).toBeGreaterThan(regionPatternTilePx(1)); // coarser
   });

   it('maps the scale slider on a log axis (endpoints, geometric-mean midpoint, monotonic)', () => {
      expect(textureScaleToSliderPos(REGION_TEXTURE_SCALE_MIN)).toBeCloseTo(0);
      expect(textureScaleToSliderPos(REGION_TEXTURE_SCALE_MAX)).toBeCloseTo(1);
      // Midpoint travel lands on the geometric mean of the bounds, not their average.
      const geoMean = Math.sqrt(REGION_TEXTURE_SCALE_MIN * REGION_TEXTURE_SCALE_MAX);
      expect(sliderPosToTextureScale(0.5)).toBeCloseTo(geoMean);
      expect(textureScaleToSliderPos(geoMean)).toBeCloseTo(0.5);
      // Equal slider steps multiply scale by a constant factor.
      const a = sliderPosToTextureScale(0.25);
      const b = sliderPosToTextureScale(0.5);
      const c = sliderPosToTextureScale(0.75);
      expect(b / a).toBeCloseTo(c / b);
   });

   it('round-trips scale through the slider position and clamps out-of-range positions', () => {
      for (const s of [0.25, 0.5, 1, 2, 4, 8]) {
         expect(sliderPosToTextureScale(textureScaleToSliderPos(s))).toBeCloseTo(s);
      }
      expect(sliderPosToTextureScale(-1)).toBe(REGION_TEXTURE_SCALE_MIN);
      expect(sliderPosToTextureScale(2)).toBe(REGION_TEXTURE_SCALE_MAX);
      // A bad scale collapses to the default's position (clamped inside the helper).
      expect(textureScaleToSliderPos(undefined)).toBeCloseTo(textureScaleToSliderPos(REGION_TEXTURE_SCALE_DEFAULT));
   });

   it('clamps the texture scale to its range, defaulting a bad value to 1', () => {
      expect(clampTextureScale(undefined)).toBe(1);
      expect(clampTextureScale(NaN)).toBe(1);
      expect(clampTextureScale(99)).toBe(REGION_TEXTURE_SCALE_MAX);
      expect(clampTextureScale(0.01)).toBe(REGION_TEXTURE_SCALE_MIN);
      expect(clampTextureScale(1.5)).toBe(1.5);
   });
});
