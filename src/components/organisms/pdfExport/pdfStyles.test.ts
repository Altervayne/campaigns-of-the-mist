// Legends parity guard: the light surface must reproduce the original baked palette, so Legends, City-light,
// and the trackers render exactly as before the styles became surface-driven.

import { describe, it, expect } from 'vitest';
import { makeStyles } from './pdfStyles';
import { LIGHT, PAPER, INK, BAND, BAND_INK, MUTED, SCRATCH, WEAK_INK, DESTRUCTIVE, mix } from '@/lib/pdfExport/pdfExportPalettes';

describe('makeStyles(LIGHT) parity', () => {
   const styles = makeStyles(LIGHT);

   it('reproduces the legacy body colors', () => {
      expect(styles.card.backgroundColor).toBe(PAPER);
      expect(styles.tagRow.color).toBe(INK);
      expect(styles.sectionBand.backgroundColor).toBe(BAND);
      expect(styles.sectionBand.color).toBe(BAND_INK);
      expect(styles.legend.color).toBe(MUTED);
      expect(styles.tagWeak.color).toBe(WEAK_INK);
      expect(styles.tagScratched.color).toBe(SCRATCH);
   });

   it('reproduces the legacy zebra tints', () => {
      expect(styles.tagRowEven.backgroundColor).toBe(mix(PAPER, INK, 0.08));
      expect(styles.tagRowOdd.backgroundColor).toBe(mix(PAPER, INK, 0.03));
      expect(styles.tagRowWeakEven.backgroundColor).toBe(mix(PAPER, DESTRUCTIVE, 0.3));
      expect(styles.tagRowWeakOdd.backgroundColor).toBe(mix(PAPER, DESTRUCTIVE, 0.16));
   });

   it('keeps the page ground constant (plain white sheet)', () => {
      expect(styles.page.backgroundColor).toBe('#ffffff');
   });

   it('memoizes per surface', () => {
      expect(makeStyles(LIGHT)).toBe(styles);
   });
});
