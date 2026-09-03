// -- Constants Imports --
import { MAP_VISUAL } from '@/lib/constants/gameVisuals';

/*
 * The single frosted-chrome recipe for every map overlay (toolbar, legend rail, quick-pin picker, breadcrumb,
 * region pill, status chips). One source so the surfaces can't drift; theme-token only, so it stays
 * palette-adaptive across game themes and light/dark.
 */
export const MAP_FROST = 'border border-border bg-card/90 backdrop-blur shadow-md';

/** The map's identity accent (from {@link MAP_VISUAL}) as a hex, so a colourless POI still reads as a map pin. */
export const MAP_ACCENT_HEX = `#${MAP_VISUAL.accentRgb.split(' ').map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;

/*
 * Stroke recipe for annotations drawn directly over map imagery (the measure ruler, the calibration segment).
 * Theme tokens read as low-contrast grey over arbitrary parchment/battlemap art, so these use a fixed
 * casing/core pair instead: a wide semi-opaque white casing under a narrower map-gold core. The white casing
 * separates from a dark map; the gold core (the map's fixed identity accent, not a theme token) reads over a
 * light one and keeps the overlay on-brand. Fixed values on purpose - content legibility over unknown imagery,
 * not chrome, so they stay put across themes.
 */
export const MAP_OVERLAY_CASING = 'rgba(255, 255, 255, 0.85)';
export const MAP_OVERLAY_CORE = '#deb846'; // MAP_VISUAL's burnished gold accent
export const MAP_OVERLAY_CASING_WIDTH = 5;
export const MAP_OVERLAY_CORE_WIDTH = 2;
