// Card-type colors for the PDF export, resolved to literal hex. react-pdf has no CSS variables and mixes
// no colors, so the app's `.card-type-*` tokens (HSL triples in src/app/global.css) are converted to hex
// here and the tints react-pdf can't derive are pre-mixed. Keep these HSL values in sync with global.css.

import type { LegendsThemeType, CityThemeType, OtherscapeThemeType } from '@/lib/types/character';
import type { GameSystem } from '@/lib/types/drawer';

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

// The body color roles a card surface drives. Legends + City cards print on light paper; Otherscape
// theme/crew/loadout print on their dark paper with light ink. `band`/`bandInk` color the section-header
// bands; `destructive` is the weakness-row tint base; `weakInk` is the weakness/scratch text color;
// `weakAccent` colors the "Weakness"/"Flaw" legend word so it flags the weakness rows (lime on Otherscape).
export interface Surface {
   paper: string;
   ink: string;
   muted: string;
   scratch: string;
   weakInk: string;
   weakAccent: string;
   band: string;
   bandInk: string;
   destructive: string;
}

// Lifted light-red for weakness text on the dark Otherscape paper (the desaturated LitM red is unreadable there).
// On the dark Otherscape cards weakness text is neutralized, not reddened: the on-screen card strips the tag's
// tint to grayscale and lifts its luminance, so it reads as a bright neutral over the faint lime weakness wash.
export const OS_WEAK_INK = hslToHex(0, 0, 90);

/** Fills the derived roles (muted/scratch) from ink+paper; `destructive` defaults to the LitM tint. */
export function buildSurface(base: {
   paper: string;
   ink: string;
   band: string;
   bandInk: string;
   weakInk: string;
   weakAccent?: string;
   destructive?: string;
}): Surface {
   return {
      paper: base.paper,
      ink: base.ink,
      muted: mix(base.ink, base.paper, 0.42),
      scratch: mix(base.ink, base.paper, 0.55),
      weakInk: base.weakInk,
      weakAccent: base.weakAccent ?? base.weakInk,
      band: base.band,
      bandInk: base.bandInk,
      destructive: base.destructive ?? DESTRUCTIVE,
   };
}

// The default light-parchment surface: its roles equal the original baked constants, so Legends, City-light,
// and the trackers render unchanged.
export const LIGHT: Surface = buildSurface({ paper: PAPER, ink: INK, band: BAND, bandInk: BAND_INK, weakInk: WEAK_INK });

/** A card type's full print palette: its body surface plus the header-band colors CardFace draws. */
export interface CardTypeStyle {
   surface: Surface;
   palette: TypePalette;
}

export const WHITE = hslToHex(0, 0, 100);

// Printer-friendly weakness color: on white paper the negative signal reads as red (as the light cards already
// do), so the dark-card gray/lime treatment gives way to a legible red for the weakness text and legend word.
export const PRINT_WEAK_RED = hslToHex(2, 62, 43);

/** The printer-friendly variant of a card style: white paper + dark ink, section bands a faint accent wash.
 *  The header/accent palette is kept, so the game's identity survives as color while the ink-heavy fills and
 *  washes (dark Otherscape paper, parchment/tint) drop out. Weakness reverts to the universal red the light
 *  cards use (the dark-card gray/lime only made sense on dark paper). The zebra and weakness washes recompute
 *  light against the white paper on their own. */
export function toPrinterFriendly(style: CardTypeStyle): CardTypeStyle {
   return {
      surface: buildSurface({
         paper: WHITE,
         ink: INK,
         band: mix(style.palette.accent, WHITE, 0.85),
         bandInk: INK,
         weakInk: PRINT_WEAK_RED,
         weakAccent: PRINT_WEAK_RED,
         destructive: DESTRUCTIVE,
      }),
      palette: style.palette,
   };
}

// --- City of Mist (light paper; see .card-type-*-com in global.css) ---

const CITY_MYTHOS: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(290, 27, 96), ink: hslToHex(325, 26, 18), band: hslToHex(293, 4, 57), bandInk: hslToHex(326, 23, 12), weakInk: WEAK_INK }),
   palette: { header: hslToHex(286, 15, 46), headerFg: hslToHex(290, 27, 96), accent: hslToHex(325, 26, 18) },
};
const CITY_LOGOS: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(30, 25, 96), ink: hslToHex(20, 26, 18), band: hslToHex(25, 4, 57), bandInk: hslToHex(20, 23, 12), weakInk: WEAK_INK }),
   palette: { header: hslToHex(19, 77, 57), headerFg: hslToHex(30, 25, 96), accent: hslToHex(19, 68, 34) },
};
export const CITY_CREW: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(210, 20, 96), ink: hslToHex(210, 26, 18), band: hslToHex(210, 8, 57), bandInk: hslToHex(210, 23, 12), weakInk: WEAK_INK }),
   palette: { header: hslToHex(210, 12, 40), headerFg: hslToHex(210, 20, 96), accent: hslToHex(210, 15, 30) },
};
export const CITY_RIFT: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(270, 8, 96), ink: hslToHex(270, 12, 18), band: hslToHex(270, 6, 57), bandInk: hslToHex(270, 10, 12), weakInk: WEAK_INK }),
   palette: { header: hslToHex(270, 10, 35), headerFg: hslToHex(270, 8, 96), accent: hslToHex(270, 12, 28) },
};

// --- Otherscape (dark paper except the merc card; see .card-type-*-otherscape / -character-os) ---

const OS_DESTRUCTIVE = hslToHex(76, 100, 70);

const OS_MYTHOS: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(268, 60, 8), ink: hslToHex(268, 30, 85), band: hslToHex(268, 40, 12), bandInk: hslToHex(268, 30, 85), weakInk: OS_WEAK_INK, weakAccent: OS_DESTRUCTIVE, destructive: OS_DESTRUCTIVE }),
   palette: { header: hslToHex(268, 65, 45), headerFg: WHITE, accent: hslToHex(268, 65, 45) },
};
const OS_SELF: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(338, 60, 8), ink: hslToHex(338, 30, 85), band: hslToHex(338, 40, 12), bandInk: hslToHex(338, 30, 85), weakInk: OS_WEAK_INK, weakAccent: OS_DESTRUCTIVE, destructive: OS_DESTRUCTIVE }),
   palette: { header: hslToHex(338, 70, 40), headerFg: WHITE, accent: hslToHex(338, 70, 40) },
};
const OS_NOISE: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(187, 60, 8), ink: hslToHex(187, 30, 85), band: hslToHex(187, 40, 12), bandInk: hslToHex(187, 30, 85), weakInk: OS_WEAK_INK, weakAccent: OS_DESTRUCTIVE, destructive: OS_DESTRUCTIVE }),
   palette: { header: hslToHex(187, 60, 35), headerFg: WHITE, accent: hslToHex(187, 60, 35) },
};
export const OS_CREW: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(200, 10, 12), ink: hslToHex(200, 15, 85), band: hslToHex(200, 10, 15), bandInk: hslToHex(200, 15, 85), weakInk: OS_WEAK_INK, weakAccent: OS_DESTRUCTIVE, destructive: OS_DESTRUCTIVE }),
   palette: { header: hslToHex(200, 15, 25), headerFg: WHITE, accent: hslToHex(200, 15, 25) },
};
export const OS_LOADOUT: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(145, 40, 8), ink: hslToHex(145, 25, 85), band: hslToHex(145, 30, 12), bandInk: hslToHex(145, 25, 85), weakInk: OS_WEAK_INK, weakAccent: OS_DESTRUCTIVE, destructive: OS_DESTRUCTIVE }),
   palette: { header: hslToHex(145, 50, 35), headerFg: WHITE, accent: hslToHex(145, 50, 35) },
};
export const OS_CHARACTER: CardTypeStyle = {
   surface: buildSurface({ paper: hslToHex(200, 8, 88), ink: hslToHex(210, 18, 18), band: hslToHex(200, 8, 75), bandInk: hslToHex(210, 18, 15), weakInk: WEAK_INK }),
   palette: { header: hslToHex(200, 8, 28), headerFg: hslToHex(200, 15, 92), accent: hslToHex(200, 12, 45) },
};

const CITY_THEME_STYLES: Record<CityThemeType, CardTypeStyle> = { Mythos: CITY_MYTHOS, Logos: CITY_LOGOS };
const OS_THEME_STYLES: Record<OtherscapeThemeType, CardTypeStyle> = { Mythos: OS_MYTHOS, Self: OS_SELF, Noise: OS_NOISE };

/** Resolves a City theme type to its print style; falls back to Mythos for an unknown type. */
export function resolveCityThemeStyle(themeType: CityThemeType): CardTypeStyle {
   return CITY_THEME_STYLES[themeType] ?? CITY_THEME_STYLES.Mythos;
}

/** Resolves an Otherscape theme type to its print style; falls back to Mythos for an unknown type. */
export function resolveOtherscapeThemeStyle(themeType: OtherscapeThemeType): CardTypeStyle {
   return OS_THEME_STYLES[themeType] ?? OS_THEME_STYLES.Mythos;
}

// --- Trackers ---
// Trackers carry no game, so they take the character's game palette. All tracker surfaces are light (see
// .card-type-{status,storytag,storytheme}-* in global.css); a widget draws its header/accent bands from its
// TrackerPalette and the body zebra/ink from the shared surface. `destructiveBg`/`destructiveFg` fill the
// story-tag weakness pill.
export interface TrackerPalette {
   header: string;
   headerFg: string;
   accent: string;
   destructiveBg: string;
   destructiveFg: string;
}

/** A game's tracker print colors: one shared body surface plus a palette per tracker kind. */
export interface TrackerPrintStyle {
   surface: Surface;
   status: TrackerPalette;
   storyTag: TrackerPalette;
   storyTheme: TrackerPalette;
}

// Legends: status + story tag share one card-type block; story theme is its own. All on the light surface,
// whose roles already equal the baked STATUS / STORY_THEME palettes.
const LEGENDS_STATUS_TRACKER: TrackerPalette = { ...STATUS, destructiveBg: DESTRUCTIVE, destructiveFg: INK };
const LEGENDS_TRACKER: TrackerPrintStyle = {
   surface: LIGHT,
   status: LEGENDS_STATUS_TRACKER,
   storyTag: LEGENDS_STATUS_TRACKER,
   storyTheme: { ...STORY_THEME, destructiveBg: DESTRUCTIVE, destructiveFg: INK },
};

// City of Mist: all three tracker kinds share one light block.
const CITY_TRACKER_SURFACE = buildSurface({ paper: hslToHex(290, 27, 96), ink: hslToHex(325, 26, 18), band: hslToHex(293, 4, 57), bandInk: hslToHex(326, 23, 12), weakInk: WEAK_INK, destructive: hslToHex(340, 79, 83) });
const CITY_TRACKER_PALETTE: TrackerPalette = { header: hslToHex(286, 35, 46), headerFg: hslToHex(290, 27, 96), accent: hslToHex(286, 35, 36), destructiveBg: hslToHex(340, 79, 83), destructiveFg: hslToHex(325, 26, 18) };
const CITY_TRACKER: TrackerPrintStyle = { surface: CITY_TRACKER_SURFACE, status: CITY_TRACKER_PALETTE, storyTag: CITY_TRACKER_PALETTE, storyTheme: CITY_TRACKER_PALETTE };

// Otherscape: all three share one block, on light paper (unlike the dark Otherscape cards). The lime accent
// is the theme color; weakness text rides the light-paper WEAK_INK like the other light surfaces.
const OS_TRACKER_SURFACE = buildSurface({ paper: hslToHex(0, 0, 92), ink: hslToHex(253, 48, 16), band: hslToHex(0, 0, 75), bandInk: hslToHex(255, 48, 11), weakInk: WEAK_INK, destructive: hslToHex(76, 100, 70) });
const OS_TRACKER_PALETTE: TrackerPalette = { header: hslToHex(190, 70, 30), headerFg: hslToHex(0, 0, 92), accent: hslToHex(76, 100, 60), destructiveBg: hslToHex(76, 100, 70), destructiveFg: hslToHex(225, 23, 8) };
const OS_TRACKER: TrackerPrintStyle = { surface: OS_TRACKER_SURFACE, status: OS_TRACKER_PALETTE, storyTag: OS_TRACKER_PALETTE, storyTheme: OS_TRACKER_PALETTE };

/** The tracker print colors for a character's game; neutral characters fall back to the Legends palette. */
export function resolveTrackerPrintStyle(game: GameSystem): TrackerPrintStyle {
   if (game === 'CITY_OF_MIST') return CITY_TRACKER;
   if (game === 'OTHERSCAPE') return OS_TRACKER;
   return LEGENDS_TRACKER;
}

/** The printer-friendly variant of a tracker style: the body surface goes white + dark ink (matching
 *  {@link toPrinterFriendly}), header/accent colors stay, and the weakness signals revert to the universal red
 *  — so a weakness story-tag pill reads red on white instead of the dark-card lime. */
export function toPrinterFriendlyTracker(style: TrackerPrintStyle): TrackerPrintStyle {
   const redPill = (p: TrackerPalette): TrackerPalette => ({ ...p, destructiveBg: DESTRUCTIVE, destructiveFg: INK });
   return {
      surface: buildSurface({
         paper: WHITE,
         ink: INK,
         band: mix(style.status.accent, WHITE, 0.85),
         bandInk: INK,
         weakInk: PRINT_WEAK_RED,
         weakAccent: PRINT_WEAK_RED,
         destructive: DESTRUCTIVE,
      }),
      status: redPill(style.status),
      storyTag: redPill(style.storyTag),
      storyTheme: redPill(style.storyTheme),
   };
}
