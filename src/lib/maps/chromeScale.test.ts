// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { CHROME_SCALE_MAX, CHROME_SCALE_MIN, chromeScaleFor, clampChromeScale } from './chromeScale';

/*
 * The chrome-scale factor: 1 (constant size) when a node opts out, else the camera zoom clamped into the
 * legible range so chrome never vanishes or explodes.
 */

describe('clampChromeScale', () => {
   it('passes an in-range value through untouched', () => {
      expect(clampChromeScale(1)).toBe(1);
      expect(clampChromeScale(0.6)).toBe(0.6);
      expect(clampChromeScale(2)).toBe(2);
   });

   it('clamps to the min/max bounds', () => {
      expect(clampChromeScale(0.05)).toBe(CHROME_SCALE_MIN);
      expect(clampChromeScale(10)).toBe(CHROME_SCALE_MAX);
   });
});

describe('chromeScaleFor', () => {
   it('is a constant 1 when the node does not scale with zoom (absent or false)', () => {
      expect(chromeScaleFor(undefined, 4)).toBe(1);
      expect(chromeScaleFor(false, 0.1)).toBe(1);
   });

   it('rides the clamped zoom when the node opts in', () => {
      expect(chromeScaleFor(true, 1)).toBe(1);
      expect(chromeScaleFor(true, 2)).toBe(2);
      expect(chromeScaleFor(true, 0.05)).toBe(CHROME_SCALE_MIN);
      expect(chromeScaleFor(true, 99)).toBe(CHROME_SCALE_MAX);
   });
});
