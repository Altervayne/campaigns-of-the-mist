// Printer-friendly transforms: the card variant moves the body onto white paper with dark ink while keeping
// the header/accent palette (game identity as color) and the weakness/destructive accents; the tracker variant
// does the same to the shared body surface only, leaving every per-kind palette untouched.

import { describe, it, expect } from 'vitest';
import {
   toPrinterFriendly,
   toPrinterFriendlyTracker,
   resolveOtherscapeThemeStyle,
   resolveTrackerPrintStyle,
   WHITE,
   INK,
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

   it('keeps the weakness and destructive accents', () => {
      expect(print.surface.weakAccent).toBe(os.surface.weakAccent);
      expect(print.surface.destructive).toBe(os.surface.destructive);
   });
});

describe('toPrinterFriendlyTracker', () => {
   const os = resolveTrackerPrintStyle('OTHERSCAPE');
   const print = toPrinterFriendlyTracker(os);

   it('moves only the body surface to white + dark ink', () => {
      expect(print.surface.paper).toBe(WHITE);
      expect(print.surface.ink).toBe(INK);
   });

   it('keeps every tracker palette unchanged', () => {
      expect(print.status).toEqual(os.status);
      expect(print.storyTag).toEqual(os.storyTag);
      expect(print.storyTheme).toEqual(os.storyTheme);
   });
});
