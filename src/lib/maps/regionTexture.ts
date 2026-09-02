// -- Type Imports --
import type { RegionTexture } from '@/lib/types/map';

/*
 * Region fill styles: the texture enum, the shared pattern GEOMETRY (used by both the on-map SVG `<pattern>`
 * defs and the editor swatch previews, so the two never drift), and the pattern-id scheme. Pure data + math,
 * no React. `none` is outline-only; `solid` is a flat translucent fill; the rest are tiling patterns tinted
 * by the region's colour.
 */

/** Every texture, in picker order (`none` first as the default). */
export const REGION_TEXTURES: RegionTexture[] = [
   'none',
   'solid',
   'stripes-vertical',
   'stripes-horizontal',
   'stripes-diagonal-down',
   'stripes-diagonal-up',
   'dots',
   'cross-dots',
];

/** Fill colour used when a region has no colour set (a translucent take on the theme ring). */
export const REGION_DEFAULT_COLOR = 'currentColor';

/** Opacity of a `solid` fill over the map. */
export const REGION_SOLID_FILL_OPACITY = 0.3;

/** Opacity of the ink (lines/dots) inside a pattern fill. */
export const REGION_PATTERN_INK_OPACITY = 0.85;

/** Base pattern tile edge in source (level-0) px; the fill shape carries size in geometry, so tiles stay square. */
export const REGION_PATTERN_TILE_PX = 22;

/** Texture-scale bounds + default (coarser tiles at higher scale). */
export const REGION_TEXTURE_SCALE_MIN = 0.25;
export const REGION_TEXTURE_SCALE_MAX = 8;
export const REGION_TEXTURE_SCALE_DEFAULT = 1;
/** Slider granularity for the scale control. */
export const REGION_TEXTURE_SCALE_STEP = 0.05;

/** Normalizes a stored/incoming scale to the valid range, falling back to the default for a bad value. */
export function clampTextureScale(scale: number | undefined): number {
   if (typeof scale !== 'number' || !Number.isFinite(scale)) return REGION_TEXTURE_SCALE_DEFAULT;
   return Math.min(REGION_TEXTURE_SCALE_MAX, Math.max(REGION_TEXTURE_SCALE_MIN, scale));
}

/** The pattern tile edge (level-0 px) for a texture scale: base size scaled, so primitives stay proportional. */
export function regionPatternTilePx(scale: number | undefined): number {
   return REGION_PATTERN_TILE_PX * clampTextureScale(scale);
}

/**
 * Slider position [0,1] for a scale, on a LOG axis: scale is multiplicative, so equal slider travel should
 * multiply by a constant factor (the midpoint is the geometric mean of the bounds, not their average).
 */
export function textureScaleToSliderPos(scale: number | undefined): number {
   return Math.log(clampTextureScale(scale) / REGION_TEXTURE_SCALE_MIN) / Math.log(REGION_TEXTURE_SCALE_MAX / REGION_TEXTURE_SCALE_MIN);
}

/** Scale for a slider position [0,1], the inverse of {@link textureScaleToSliderPos}. */
export function sliderPosToTextureScale(pos: number): number {
   const clampedPos = Math.min(1, Math.max(0, pos));
   return clampTextureScale(REGION_TEXTURE_SCALE_MIN * (REGION_TEXTURE_SCALE_MAX / REGION_TEXTURE_SCALE_MIN) ** clampedPos);
}

/**
 * A texture's primitives in a UNIT tile [0,1]^2, resolution-independent so the same shape drives the map
 * pattern (scaled to {@link REGION_PATTERN_TILE_PX}) and a small preview swatch (scaled to its box). `null`
 * for `none`/`solid`, which need no `<pattern>`.
 */
export interface PatternGeometry {
   /** Line segments, coords as tile fractions. */
   lines: { x1: number; y1: number; x2: number; y2: number }[];
   /** Filled dots, coords + radius as tile fractions. */
   dots: { cx: number; cy: number; r: number }[];
   /** Line stroke width as a tile fraction. */
   strokeWidth: number;
}

/** The tiling primitives for `texture`, or `null` when it needs no pattern (`none`/`solid`). */
export function patternGeometry(texture: RegionTexture): PatternGeometry | null {
   switch (texture) {
      case 'stripes-vertical':
         return { lines: [{ x1: 0.5, y1: 0, x2: 0.5, y2: 1 }], dots: [], strokeWidth: 0.2 };
      case 'stripes-horizontal':
         return { lines: [{ x1: 0, y1: 0.5, x2: 1, y2: 0.5 }], dots: [], strokeWidth: 0.2 };
      // A diagonal needs the main corner-to-corner line PLUS two half-diagonals that overrun the opposite
      // corners (coords past [0,1], clipped by the tile): without them the bare corners break the hatch into
      // disconnected pointed segments instead of continuous parallel lines.
      case 'stripes-diagonal-down':
         return { lines: [
            { x1: 0, y1: 0, x2: 1, y2: 1 },
            { x1: -0.25, y1: 0.75, x2: 0.25, y2: 1.25 },
            { x1: 0.75, y1: -0.25, x2: 1.25, y2: 0.25 },
         ], dots: [], strokeWidth: 0.2 };
      case 'stripes-diagonal-up':
         return { lines: [
            { x1: 0, y1: 1, x2: 1, y2: 0 },
            { x1: -0.25, y1: 0.25, x2: 0.25, y2: -0.25 },
            { x1: 0.75, y1: 1.25, x2: 1.25, y2: 0.75 },
         ], dots: [], strokeWidth: 0.2 };
      case 'dots':
         return { lines: [], dots: [{ cx: 0.5, cy: 0.5, r: 0.24 }], strokeWidth: 0 };
      case 'cross-dots':
         // Small crossing strokes: a field of little Xs.
         return { lines: [{ x1: 0.3, y1: 0.3, x2: 0.7, y2: 0.7 }, { x1: 0.3, y1: 0.7, x2: 0.7, y2: 0.3 }], dots: [], strokeWidth: 0.14 };
      case 'none':
      case 'solid':
         return null;
   }
}

/** Whether a texture renders via an SVG `<pattern>` def (vs. `none`/`solid`, handled inline). */
export function textureNeedsPattern(texture: RegionTexture | undefined): boolean {
   return !!texture && patternGeometry(texture) !== null;
}

/**
 * A stable, collision-free `<pattern>` id for a region+texture+scale. Keyed by all three (scale quantized to
 * whole percent) so two regions differing only in scale never share a def; defs are rendered only for the
 * currently-shown textured regions, so none leak.
 */
export function regionPatternId(regionId: string, texture: RegionTexture, scale: number | undefined): string {
   return `map-region-fill-${regionId}-${texture}-s${Math.round(clampTextureScale(scale) * 100)}`;
}
