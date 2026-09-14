// Printer-friendly transforms: the card variant moves the body onto white paper with dark ink while keeping
// the header/accent palette (game identity as color); weakness reverts to the universal red the light cards
// use. The tracker variant does the same to the shared body surface and reddens each kind's weakness pill.

import { describe, it, expect } from 'vitest';
import {
   toPrinterFriendly,
   toPrinterFriendlyTracker,
   resolveOtherscapeThemeStyle,
   resolveTrackerPrintStyle,
   WHITE,
   INK,
   DESTRUCTIVE,
   PRINT_WEAK_RED,
} from './pdfExportPalettes';

describe('toPrinterFriendly', () => {
   const os = resolveOtherscapeThemeStyle('Mythos'); // a dark Otherscape card style
   const print = toPrinterFriendly(os);

   it('moves the body onto white paper with dark ink', () => {
      expect(os.surface.paper).not.toBe(WHITE);
      expect(print.surface.paper).toBe(WHITE);
      expect(print.surface.ink).toBe(INK);
   });

   it('keeps the header/accent palette unchanged (game identity as color)', () => {
      expect(print.palette).toEqual(os.palette);
   });

   it('reverts weakness to the universal red on white paper', () => {
      // The dark card carried a gray weak ink and a lime weakness accent; the print variant drops both for red.
      expect(print.surface.weakInk).toBe(PRINT_WEAK_RED);
      expect(print.surface.weakAccent).toBe(PRINT_WEAK_RED);
      expect(print.surface.weakAccent).not.toBe(os.surface.weakAccent);
      expect(print.surface.destructive).toBe(DESTRUCTIVE);
   });
});

describe('toPrinterFriendlyTracker', () => {
   const os = resolveTrackerPrintStyle('OTHERSCAPE');
   const print = toPrinterFriendlyTracker(os);

   it('moves only the body surface to white + dark ink', () => {
      expect(print.surface.paper).toBe(WHITE);
      expect(print.surface.ink).toBe(INK);
   });

   it('keeps each palette header/accent but reddens the weakness pill', () => {
      // Header/accent identity survives; only the weakness pill flood reverts to red on white.
      expect(print.storyTag.header).toBe(os.storyTag.header);
      expect(print.storyTag.accent).toBe(os.storyTag.accent);
      expect(print.storyTag.destructiveBg).toBe(DESTRUCTIVE);
      expect(print.storyTag.destructiveFg).toBe(INK);
      expect(print.storyTag.destructiveBg).not.toBe(os.storyTag.destructiveBg);
   });
});
