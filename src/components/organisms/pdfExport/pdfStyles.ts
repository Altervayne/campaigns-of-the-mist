// Sheet geometry + the shared react-pdf StyleSheet for the character export. All text is the built-in
// Helvetica (Arial-equivalent); hierarchy comes from weight, size, caps, and letter-spacing, not separate
// faces, so nothing is embedded and every label/tag stays selectable.

import { StyleSheet, Font } from '@react-pdf/renderer';
import { PAPER, INK, MUTED, SCRATCH, BAND, BAND_INK, WEAK_INK, mix } from '@/lib/pdfExport/pdfExportPalettes';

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

export const styles = StyleSheet.create({
   page: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      padding: PAD,
      backgroundColor: '#efe6d3',
      fontFamily: SANS,
      fontSize: 8.5,
      color: INK,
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
      backgroundColor: PAPER,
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

   legend: { textAlign: 'center', fontFamily: SANS, fontWeight: 'bold', fontSize: 7, letterSpacing: 0.8, textTransform: 'uppercase', color: MUTED, paddingVertical: 3 },
   legendWeak: { color: WEAK_INK },

   mainTagBand: {
      borderTopWidth: 1,
      borderBottomWidth: 1,
      paddingVertical: 7,
      paddingHorizontal: 6,
      justifyContent: 'center',
   },
   mainTag: { fontFamily: SANS, fontWeight: 'bold', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5, textAlign: 'center', color: INK, lineHeight: 1.2 },
   mainTagActive: { textDecoration: 'underline' },
   mainTagScratched: { textDecoration: 'line-through', color: SCRATCH },

   body: { flexGrow: 1, paddingTop: 2 },

   sectionBand: {
      backgroundColor: BAND,
      borderTopWidth: 0.5,
      borderBottomWidth: 0.5,
      borderColor: mix(INK, PAPER, 0.7),
      textAlign: 'center',
      fontFamily: SANS, fontWeight: 'bold',
      fontSize: 8,
      letterSpacing: 0.5,
      color: BAND_INK,
      paddingVertical: 3,
   },
   sectionLabel: {
      fontFamily: SANS, fontWeight: 'bold',
      fontSize: 7,
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: MUTED,
      textAlign: 'center',
      marginTop: 7,
      marginBottom: 2,
   },

   // Zebra tag rows (the card's table-esque tag list)
   tagRow: {
      width: '100%',
      textAlign: 'center',
      paddingVertical: 3,
      paddingHorizontal: 5,
      fontFamily: SANS,
      fontSize: 8.5,
      color: INK,
   },
   tagActive: { textDecoration: 'underline' },
   tagScratched: { textDecoration: 'line-through', color: SCRATCH },
   tagWeak: { color: WEAK_INK },

   // Bland rows (quintessences, improvements)
   blandRow: {
      width: '100%',
      textAlign: 'center',
      paddingVertical: 3,
      paddingHorizontal: 5,
      fontFamily: SANS,
      fontSize: 8.5,
      borderBottomWidth: 0.5,
      borderBottomColor: mix(INK, PAPER, 0.85),
   },

   // Fellowship / relationships table
   fellowHeadRow: { flexDirection: 'row', backgroundColor: mix(PAPER, INK, 0.1) },
   fellowHeadCell: {
      flex: 1,
      textAlign: 'center',
      fontFamily: SANS, fontWeight: 'bold',
      fontSize: 7,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      color: MUTED,
      paddingVertical: 2,
      borderBottomWidth: 0.5,
      borderBottomColor: mix(INK, PAPER, 0.8),
   },
   fellowRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: mix(INK, PAPER, 0.85) },
   fellowCell: { flex: 1, textAlign: 'center', fontFamily: SANS, fontSize: 8.5, paddingVertical: 3, paddingHorizontal: 3 },

   // Quest footer: tinted header band + plain-bg text below (matches the card's section headers).
   questLabel: {
      width: '100%',
      textAlign: 'center',
      backgroundColor: BAND,
      borderTopWidth: 0.5,
      borderBottomWidth: 0.5,
      borderColor: mix(INK, PAPER, 0.7),
      fontFamily: SANS, fontWeight: 'bold',
      fontSize: 7,
      letterSpacing: 1.5,
      textTransform: 'uppercase',
      color: BAND_INK,
      paddingVertical: 3,
   },
   questText: {
      fontFamily: SANS,
      fontSize: 8.5,
      textAlign: 'center',
      color: INK,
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
      borderTopColor: mix(INK, PAPER, 0.7),
      paddingVertical: 6,
      paddingHorizontal: 4,
   },
   track: { flexDirection: 'column', alignItems: 'center' },
   trackLabel: { fontFamily: SANS, fontWeight: 'bold', fontSize: 6.5, letterSpacing: 0.3, textTransform: 'uppercase', color: MUTED, marginBottom: 3 },
   pipsRow: { flexDirection: 'row' },
   pip: { width: 7, height: 7, borderRadius: 4, borderWidth: 1, marginHorizontal: 1 },

   // Portrait
   portraitImg: { width: '100%', flexGrow: 1, objectFit: 'cover' },
   portraitEmpty: {
      width: '100%',
      flexGrow: 1,
      backgroundColor: mix(PAPER, INK, 0.12),
      alignItems: 'center',
      justifyContent: 'center',
   },
   portraitEmptyText: { fontFamily: SANS, fontWeight: 'bold', fontSize: 7, letterSpacing: 1, textTransform: 'uppercase', color: MUTED },
   portraitCaption: {
      fontFamily: SANS, fontWeight: 'bold',
      fontSize: 8,
      letterSpacing: 1.5,
      textTransform: 'uppercase',
      textAlign: 'center',
      paddingVertical: 6,
   },

   // Hero
   heroName: { fontFamily: SANS, fontWeight: 'bold', fontSize: 15, textTransform: 'uppercase', letterSpacing: 0.8, textAlign: 'center', color: INK, paddingVertical: 6, paddingHorizontal: 5, lineHeight: 1.2 },
   // Growing spacer pushes the Promise/Quintessences block to the card's footer; padding keeps it off the
   // bottom edge (and tidy when Quintessences is empty).
   heroSpacer: { flexGrow: 1, minHeight: 10 },
   heroFooter: { paddingBottom: 10 },
   promiseRow: { flexDirection: 'row', justifyContent: 'center', paddingVertical: 6, borderTopWidth: 0.5, borderBottomWidth: 0.5, borderColor: mix(INK, PAPER, 0.8) },

   // Placeholder (a card type whose PDF view isn't implemented yet)
   placeholderBody: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
   placeholderText: { fontFamily: SANS, fontSize: 8, textAlign: 'center', color: MUTED, lineHeight: 1.3 },

   // Status tracker rows: a name beside its tier pips.
   statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 5,
      paddingHorizontal: 7,
      borderBottomWidth: 0.5,
      borderBottomColor: mix(INK, PAPER, 0.85),
   },
   statusName: { fontFamily: SANS, fontSize: 8.5, color: INK, flex: 1, marginRight: 6 },
   emptyNote: { fontFamily: SANS, fontSize: 8, textAlign: 'center', color: MUTED, paddingVertical: 10 },
});
