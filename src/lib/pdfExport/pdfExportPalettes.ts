// Card-type colors for the PDF export, resolved to literal hex. react-pdf has no CSS variables and mixes
// no colors, so the app's `.card-type-*` tokens (HSL triples in src/app/global.css) are converted to hex
// here and the tints react-pdf can't derive are pre-mixed. Keep these HSL values in sync with global.css.

import type { LegendsThemeType } from '@/lib/types/character';

/** Converts an HSL triple (h in degrees, s/l in percent) to a `#rrggbb` string. */
export function hslToHex(h: number, s: number, l: number): string {
   const sat = s / 100;
   const lum = l / 100;
   const c = (1 - Math.abs(2 * lum - 1)) * sat;
   const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
   const m = lum - c / 2;
   let r = 0;
   let g = 0;
   let b = 0;
   if (h < 60) [r, g, b] = [c, x, 0];
   else if (h < 120) [r, g, b] = [x, c, 0];
   else if (h < 180) [r, g, b] = [0, c, x];
   else if (h < 240) [r, g, b] = [0, x, c];
   else if (h < 300) [r, g, b] = [x, 0, c];
   else [r, g, b] = [c, 0, x];
   const hex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
   return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** Blends two hex colors; `t` is the weight toward `b`. Derives tints react-pdf can't mix at render time. */
export function mix(a: string, b: string, t: number): string {
   const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
   const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
   const ch = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
   return `#${ch.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

// Shared LitM parchment palette (paper/ink/bands are identical across the light theme types).
export const PAPER = hslToHex(39, 62, 92); // --card-paper-bg
export const INK = hslToHex(214, 14, 22); // --card-paper-fg + --card-border
export const MUTED = mix(INK, PAPER, 0.42);
export const SCRATCH = mix(INK, PAPER, 0.55);
export const BAND = hslToHex(44, 42, 77); // --card-popover-bg (section-header band)
export const BAND_INK = hslToHex(43, 31, 25); // --card-popover-fg
export const HEADER_FG = hslToHex(0, 0, 94); // --card-header-fg (light types)
export const DESTRUCTIVE = hslToHex(10, 79, 83); // --card-destructive-bg
export const WEAK_INK = '#6f4340';

export interface TypePalette {
   header: string;
   headerFg: string;
   accent: string;
}

// LitM theme types (matching .card-type-origin/adventure/greatness).
export const THEME_TYPES: Record<LegendsThemeType, TypePalette> = {
   Origin: { header: hslToHex(131, 8, 51), headerFg: HEADER_FG, accent: hslToHex(89, 13, 58) },
   Adventure: { header: hslToHex(15, 30, 49), headerFg: HEADER_FG, accent: hslToHex(28, 69, 56) },
   Greatness: { header: hslToHex(235, 10, 51), headerFg: HEADER_FG, accent: hslToHex(214, 14, 22) },
};

export const HERO: TypePalette = { header: hslToHex(216, 35, 35), headerFg: hslToHex(40, 68, 92), accent: hslToHex(216, 35, 25) }; // .card-type-hero
export const FELLOWSHIP: TypePalette = { header: hslToHex(25, 45, 25), headerFg: hslToHex(220, 13, 94), accent: hslToHex(25, 45, 25) }; // .card-type-fellowship
export const IMAGE: TypePalette = { header: hslToHex(220, 9, 30), headerFg: HEADER_FG, accent: hslToHex(220, 9, 30) }; // .card-type-image

// Trackers are game-agnostic; a LEGENDS sheet colors them from the LitM tracker types.
export const STATUS: TypePalette = { header: hslToHex(120, 26, 43), headerFg: hslToHex(40, 68, 92), accent: hslToHex(120, 60, 25) }; // .card-type-status-legends
export const STORY_THEME: TypePalette = { header: hslToHex(43, 50, 40), headerFg: hslToHex(40, 68, 92), accent: hslToHex(43, 75, 60) }; // .card-type-storytheme-legends

/** Resolves a LitM theme type to its band palette; falls back to Origin for an unknown type. */
export function resolveThemePalette(themeType: LegendsThemeType): TypePalette {
   return THEME_TYPES[themeType] ?? THEME_TYPES.Origin;
}
