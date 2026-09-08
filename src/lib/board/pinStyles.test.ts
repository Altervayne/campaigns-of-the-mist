// -- Test Imports --
import { describe, expect, it } from 'vitest';

// -- Subject Imports --
import { DEFAULT_PIN_STYLE, PIN_STYLES, pinOutline, resolvePinStyle, roundedPinRect } from './pinStyles';

describe('resolvePinStyle', () => {
   it('falls back to ball for an absent style', () => {
      expect(resolvePinStyle(undefined)).toBe('ball');
      expect(DEFAULT_PIN_STYLE).toBe('ball');
   });

   it('falls back to ball for an unknown style', () => {
      expect(resolvePinStyle('tack')).toBe('ball'); // a gallery style that was not shipped
      expect(resolvePinStyle('')).toBe('ball');
   });

   it('falls back to ball for the retired flag/pennant styles', () => {
      expect(resolvePinStyle('flag')).toBe('ball');
      expect(resolvePinStyle('pennant')).toBe('ball');
   });

   it('passes every known style through unchanged', () => {
      for (const style of PIN_STYLES) expect(resolvePinStyle(style)).toBe(style);
   });
});

describe('PIN_STYLES', () => {
   it('is the 13-style set with ball first (no flag/pennant)', () => {
      expect(PIN_STYLES).toHaveLength(13);
      expect(PIN_STYLES[0]).toBe('ball');
      expect(new Set(PIN_STYLES).size).toBe(13); // no duplicate keys
      expect(PIN_STYLES).not.toContain('flag');
      expect(PIN_STYLES).not.toContain('pennant');
   });
});

describe('pinOutline', () => {
   it('gives ball the box/2 circle (identical to the pre-outline geometry)', () => {
      expect(pinOutline('ball')).toEqual({ kind: 'circle', r: 0.5 });
   });

   it('gives bullseye its true inset circle, smaller than box/2', () => {
      const outline = pinOutline('bullseye');
      expect(outline?.kind).toBe('circle');
      if (outline?.kind === 'circle') expect(outline.r).toBeCloseTo(9.5 / 24);
      if (outline?.kind === 'circle') expect(outline.r).toBeLessThan(0.5);
   });

   it('gives an angular style a polygon of its exact vertices in centre-origin units', () => {
      const outline = pinOutline('diamond');
      expect(outline?.kind).toBe('polygon');
      if (outline?.kind === 'polygon') {
         expect(outline.points).toHaveLength(4);
         // The top vertex (12,2.6) normalizes to (0, 2.6/24 - 0.5).
         expect(outline.points[0].x).toBeCloseTo(0);
         expect(outline.points[0].y).toBeCloseTo(2.6 / 24 - 0.5);
      }
   });

   it('keeps a curved-shape polygon within the ~24-vertex budget', () => {
      for (const style of ['shield', 'sparkle', 'heart', 'rosette', 'marker'] as const) {
         const outline = pinOutline(style);
         expect(outline?.kind).toBe('polygon');
         if (outline?.kind === 'polygon') expect(outline.points.length).toBeLessThanOrEqual(24);
      }
   });

   it('has no outline for rounded (it reuses the rect+radius clip)', () => {
      expect(pinOutline('rounded')).toBeUndefined();
   });
});

describe('roundedPinRect', () => {
   it('insets the rect to the visible square and carries its corner radius', () => {
      const rect = roundedPinRect(0, 0, 24, 24); // a box whose viewBox and world units align
      expect(rect.x).toBeCloseTo(3.5);
      expect(rect.y).toBeCloseTo(3.5);
      expect(rect.width).toBeCloseTo(17);
      expect(rect.height).toBeCloseTo(17);
      expect(rect.radius).toBeCloseTo(4.5);
   });
});
