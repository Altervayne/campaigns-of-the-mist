// Sheet geometry + the per-surface react-pdf StyleSheet for the character export. All text is the built-in
// Helvetica (Arial-equivalent); hierarchy comes from weight, size, caps, and letter-spacing, not separate
// faces, so nothing is embedded and every label/tag stays selectable. Each card renders with its own body
// surface (light parchment for Legends/City, dark paper for Otherscape), so every tint is a function of the
// surface's paper/ink/destructive and interpolates on dark paper too.

import { StyleSheet, Font } from '@react-pdf/renderer';
import type { Surface } from '@/lib/pdfExport/pdfExportPalettes';
import { mix } from '@/lib/pdfExport/pdfExportPalettes';

export const SANS = 'Helvetica';

// Keep names/tags intact on the narrow faces: never hyphenate mid-word (wrap whole words instead).
Font.registerHyphenationCallback((word) => [word]);

// A4 landscape, in points. Four faces across the page, so faces are width-bound; height follows the app
// aspect ratio (near-full-height, centered vertically).
export const PAGE_W = 841.89;
export const PAD = 18;
export const HAIRLINE = 2; // gap within a front/back pair (they read as one card opened)
export const BETWEEN = 20; // gap between the two cards on a page
const USABLE_W = PAGE_W - PAD * 2;
export const FLIP_RATIO = 250 / 600; // theme + hero flip-cards: w-62.5 h-150
export const DEFAULT_PORTRAIT_RATIO = 300 / 400;

// Widest face that lets two front/back pairs sit side by side; small safety margin against overflow.
export const FACE_W = (USABLE_W - 2 * HAIRLINE - BETWEEN) / 4 - 2.5;
export const FACE_H = FACE_W / FLIP_RATIO;

// Tracker widget sizes (points), at the on-screen aspect ratios, tuned so 3-4 sit per row on the flowing
// trackers page. Story-tag/story-theme heights are minimums: both grow to fit their text rather than clip.
export const TRACKER_STATUS_W = 140;
export const TRACKER_STATUS_H = 50; // a compact 6-tier bar (the game's status track)
export const TRACKER_STORYTAG_W = 172;
export const TRACKER_STORYTAG_H = 34; // 220 x 55 on screen
export const TRACKER_STORYTHEME_W = 195;
export const TRACKER_STORYTHEME_H = 171; // 250 x 220 on screen

// The desk behind the cards: a fixed parchment ground, not a card surface.
const PAGE_GROUND = '#efe6d3';

type StyleSheetInput = Parameters<typeof StyleSheet.create>[0];

/** Builds the full StyleSheet for one body surface. Colors that vary by surface read from its roles. */
function buildStyles(s: Surface): StyleSheetInput {
   return {
      page: {
         flexDirection: 'row',
         justifyContent: 'center',
         alignItems: 'center',
         padding: PAD,
         backgroundColor: PAGE_GROUND,
         fontFamily: SANS,
         fontSize: 8.5,
         color: s.ink,
         lineHeight: 1.2,
      },
      // The trackers section's own page: same parchment ground, but a top-to-bottom column of groups.
      trackersPage: {
         flexDirection: 'column',
         padding: PAD,
         backgroundColor: PAGE_GROUND,
         fontFamily: SANS,
         fontSize: 8.5,
         color: s.ink,
         lineHeight: 1.2,
      },
      unit: { marginHorizontal: BETWEEN / 2 },
      faces: { flexDirection: 'row' },
      face: { height: FACE_H },
      faceGap: { marginLeft: HAIRLINE },

      // Card frame
      card: {
         width: '100%',
         height: '100%',
         backgroundColor: s.paper,
         borderWidth: 1.5,
         borderRadius: 8,
         overflow: 'hidden',
      },
      headerBand: {
         flexDirection: 'row',
         alignItems: 'center',
         justifyContent: 'space-between',
         paddingVertical: 5,
         paddingHorizontal: 7,
      },
      headerTitle: { flex: 1, fontFamily: SANS, fontWeight: 'bold', fontSize: 9, letterSpacing: 0.3, textTransform: 'uppercase', lineHeight: 1.1 },
      headerType: { flexShrink: 0, marginLeft: 5, fontFamily: SANS, fontWeight: 'bold', fontSize: 7.5, letterSpacing: 1, textTransform: 'uppercase', opacity: 0.92 },

      legend: { textAlign: 'center', fontFamily: SANS, fontWeight: 'bold', fontSize: 7, letterSpacing: 0.8, textTransform: 'uppercase', color: s.muted, paddingVertical: 3 },
      legendWeak: { color: s.weakAccent },

      mainTagBand: {
         borderTopWidth: 1,
         borderBottomWidth: 1,
         paddingVertical: 7,
         paddingHorizontal: 6,
         justifyContent: 'center',
      },
      mainTag: { fontFamily: SANS, fontWeight: 'bold', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5, textAlign: 'center', color: s.ink, lineHeight: 1.2 },
      mainTagActive: { textDecoration: 'underline' },
      mainTagScratched: { textDecoration: 'line-through', color: s.scratch },

      body: { flexGrow: 1, paddingTop: 2 },

      sectionBand: {
         backgroundColor: s.band,
         borderTopWidth: 0.5,
         borderBottomWidth: 0.5,
         borderColor: mix(s.ink, s.paper, 0.7),
         textAlign: 'center',
         fontFamily: SANS, fontWeight: 'bold',
         fontSize: 8,
         letterSpacing: 0.5,
         color: s.bandInk,
         paddingVertical: 3,
      },
      sectionLabel: {
         fontFamily: SANS, fontWeight: 'bold',
         fontSize: 7,
         letterSpacing: 1,
         textTransform: 'uppercase',
         color: s.muted,
         textAlign: 'center',
         marginTop: 7,
         marginBottom: 2,
      },

      // Zebra tag rows (the card's table-esque tag list). Even/odd + weakness tints are named here so the
      // row components don't re-derive surface colors.
      tagRow: {
         width: '100%',
         textAlign: 'center',
         paddingVertical: 3,
         paddingHorizontal: 5,
         fontFamily: SANS,
         fontSize: 8.5,
         color: s.ink,
      },
      tagRowEven: { backgroundColor: mix(s.paper, s.ink, 0.08) },
      tagRowOdd: { backgroundColor: mix(s.paper, s.ink, 0.03) },
      tagRowWeakEven: { backgroundColor: mix(s.paper, s.destructive, 0.3) },
      tagRowWeakOdd: { backgroundColor: mix(s.paper, s.destructive, 0.16) },
      tagActive: { textDecoration: 'underline' },
      tagScratched: { textDecoration: 'line-through', color: s.scratch },
      tagWeak: { color: s.weakInk },
      tagMuted: { color: s.muted },

      // Bland rows (quintessences, improvements)
      blandRow: {
         width: '100%',
         textAlign: 'center',
         paddingVertical: 3,
         paddingHorizontal: 5,
         fontFamily: SANS,
         fontSize: 8.5,
         borderBottomWidth: 0.5,
         borderBottomColor: mix(s.ink, s.paper, 0.85),
      },

      // Fellowship / relationships table
      fellowHeadRow: { flexDirection: 'row', backgroundColor: mix(s.paper, s.ink, 0.1) },
      fellowHeadCell: {
         flex: 1,
         textAlign: 'center',
         fontFamily: SANS, fontWeight: 'bold',
         fontSize: 7,
         letterSpacing: 0.5,
         textTransform: 'uppercase',
         color: s.muted,
         paddingVertical: 2,
         borderBottomWidth: 0.5,
         borderBottomColor: mix(s.ink, s.paper, 0.8),
      },
      fellowRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: mix(s.ink, s.paper, 0.85) },
      fellowCell: { flex: 1, textAlign: 'center', fontFamily: SANS, fontSize: 8.5, color: s.ink, paddingVertical: 3, paddingHorizontal: 3 },

      // Quest / footer: tinted header band + plain-bg text below (matches the card's section headers).
      questLabel: {
         width: '100%',
         textAlign: 'center',
         backgroundColor: s.band,
         borderTopWidth: 0.5,
         borderBottomWidth: 0.5,
         borderColor: mix(s.ink, s.paper, 0.7),
         fontFamily: SANS, fontWeight: 'bold',
         fontSize: 7,
         letterSpacing: 1.5,
         textTransform: 'uppercase',
         color: s.bandInk,
         paddingVertical: 3,
      },
      questText: {
         fontFamily: SANS,
         fontSize: 8.5,
         textAlign: 'center',
         color: s.ink,
         paddingHorizontal: 8,
         paddingBottom: 6,
         paddingTop: 5,
         lineHeight: 1.2,
      },

      // Pip tracks
      tracksRow: {
         flexDirection: 'row',
         justifyContent: 'space-around',
         borderTopWidth: 1,
         borderTopColor: mix(s.ink, s.paper, 0.7),
         paddingVertical: 6,
         paddingHorizontal: 4,
      },
      track: { flexDirection: 'column', alignItems: 'center' },
      trackLabel: { fontFamily: SANS, fontWeight: 'bold', fontSize: 6.5, letterSpacing: 0.3, textTransform: 'uppercase', color: s.muted, marginBottom: 3 },
      pipsRow: { flexDirection: 'row' },
      pip: { width: 7, height: 7, borderRadius: 4, borderWidth: 1, marginHorizontal: 1 },

      // Wildcard-slots line (loadout): a labeled integer row, no pips.
      wildcardRow: {
         flexDirection: 'row',
         alignItems: 'center',
         justifyContent: 'space-between',
         paddingVertical: 5,
         paddingHorizontal: 7,
         borderTopWidth: 0.5,
         borderBottomWidth: 0.5,
         borderColor: mix(s.ink, s.paper, 0.7),
         backgroundColor: mix(s.paper, s.ink, 0.06),
      },
      wildcardLabel: { fontFamily: SANS, fontWeight: 'bold', fontSize: 7.5, letterSpacing: 0.5, textTransform: 'uppercase', color: s.muted },
      wildcardValue: { fontFamily: SANS, fontWeight: 'bold', fontSize: 10, color: s.ink },

      // Merc card: the resolved essence name under the hexagon, and centering for the diagram.
      essenceDiagram: { alignItems: 'center', paddingTop: 4, paddingBottom: 2 },
      essenceName: { fontFamily: SANS, fontWeight: 'bold', fontSize: 9, letterSpacing: 0.5, textTransform: 'uppercase', textAlign: 'center', color: s.ink, paddingVertical: 4 },

      // Portrait
      portraitImg: { width: '100%', flexGrow: 1, objectFit: 'cover' },
      portraitEmpty: {
         width: '100%',
         flexGrow: 1,
         backgroundColor: mix(s.paper, s.ink, 0.12),
         alignItems: 'center',
         justifyContent: 'center',
      },
      portraitEmptyText: { fontFamily: SANS, fontWeight: 'bold', fontSize: 7, letterSpacing: 1, textTransform: 'uppercase', color: s.muted },
      portraitCaption: {
         fontFamily: SANS, fontWeight: 'bold',
         fontSize: 8,
         letterSpacing: 1.5,
         textTransform: 'uppercase',
         textAlign: 'center',
         paddingVertical: 6,
      },

      // Hero
      heroName: { fontFamily: SANS, fontWeight: 'bold', fontSize: 15, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'center', color: s.ink, paddingVertical: 6, paddingHorizontal: 5, lineHeight: 1.2 },
      // Growing spacer pushes the Promise/Quintessences block to the card's footer; padding keeps it off the
      // bottom edge (and tidy when Quintessences is empty).
      heroSpacer: { flexGrow: 1, minHeight: 10 },
      heroFooter: { paddingBottom: 10 },
      promiseRow: { flexDirection: 'row', justifyContent: 'center', paddingVertical: 6, borderTopWidth: 0.5, borderBottomWidth: 0.5, borderColor: mix(s.ink, s.paper, 0.8) },

      // Placeholder (a card type whose PDF view isn't implemented yet)
      placeholderBody: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
      placeholderText: { fontFamily: SANS, fontSize: 8, textAlign: 'center', color: s.muted, lineHeight: 1.3 },

      emptyNote: { fontFamily: SANS, fontSize: 8, textAlign: 'center', color: s.muted, paddingVertical: 10 },

      // --- Trackers section (flowing widgets on their own page) ---
      trackersColumn: { flexDirection: 'column', width: '100%' },
      trackerGroup: { marginBottom: 10 },
      trackerGroupLabel: { fontFamily: SANS, fontWeight: 'bold', fontSize: 8, letterSpacing: 1, textTransform: 'uppercase', color: s.muted, marginBottom: 4 },
      trackerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 8 },

      // Status widget: header band (name) over a row of equal tier columns; each column is a zebra wash with
      // a check at the top (active tiers only) and a big tier number at the bottom.
      statusWidget: { width: TRACKER_STATUS_W, height: TRACKER_STATUS_H, borderWidth: 1.5, borderColor: s.ink, borderRadius: 6, overflow: 'hidden', flexDirection: 'column' },
      statusHeader: { paddingVertical: 2, paddingHorizontal: 6 }, // backgroundColor set inline (header)
      statusHeaderName: { fontFamily: SANS, fontWeight: 'bold', fontSize: 8.5 }, // color set inline (headerFg)
      statusTiers: { flexDirection: 'row', flexGrow: 1 },
      statusTier: { flex: 1, flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 2, paddingHorizontal: 2 },
      statusTierEven: { backgroundColor: mix(s.paper, s.ink, 0.1) },
      statusTierOdd: { backgroundColor: mix(s.paper, s.ink, 0.02) },
      statusTierCheck: { height: 8, alignItems: 'center' }, // fixed slot keeps the number at the bottom
      statusTierNum: { fontFamily: SANS, fontWeight: 'bold', fontSize: 10, color: s.ink, lineHeight: 1 },

      // Story-tag widget: one wide pill. Weakness fills bg/fg from the palette; scratched strikes + dims.
      storyTagPill: { width: TRACKER_STORYTAG_W, minHeight: TRACKER_STORYTAG_H, borderWidth: 1.5, borderColor: s.ink, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center', backgroundColor: s.paper },
      storyTagText: { fontFamily: SANS, fontWeight: 'bold', fontSize: 9, textAlign: 'center', color: s.ink },
      storyTagScratched: { textDecoration: 'line-through', opacity: 0.5 },

      // Story-theme widget: the main-tag band is the header; power then weakness tags follow as zebra rows.
      storyThemeWidget: { width: TRACKER_STORYTHEME_W, minHeight: TRACKER_STORYTHEME_H, backgroundColor: s.paper, borderWidth: 1.5, borderColor: s.ink, borderRadius: 6, overflow: 'hidden', flexDirection: 'column' },
      storyThemeHeader: { paddingVertical: 6, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2 }, // backgroundColor + borderBottomColor set inline
      storyThemeMainTag: { fontFamily: SANS, fontWeight: 'bold', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5, textAlign: 'center', lineHeight: 1.2 }, // color set inline (headerFg)
      storyThemeMainTagActive: { textDecoration: 'underline' },
      storyThemeMainTagScratched: { textDecoration: 'line-through', opacity: 0.5 },
   };
}

/** A stable cache key for a surface: its roles fully determine the styles. */
function surfaceKey(s: Surface): string {
   return [s.paper, s.ink, s.muted, s.scratch, s.weakInk, s.weakAccent, s.band, s.bandInk, s.destructive].join('|');
}

const styleCache = new Map<string, ReturnType<typeof StyleSheet.create>>();

/** The StyleSheet for a body surface, memoized so it isn't rebuilt per render. */
export function makeStyles(surface: Surface): ReturnType<typeof StyleSheet.create> {
   const key = surfaceKey(surface);
   const cached = styleCache.get(key);
   if (cached) return cached;
   const styles = StyleSheet.create(buildStyles(surface));
   styleCache.set(key, styles);
   return styles;
}
