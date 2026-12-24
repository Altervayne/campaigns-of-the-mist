// -- Library Imports --
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// -- Utils Imports --
import { contrastRatio, parseColorToRgb, rgbToHex } from '@/lib/color';
import { AA_CONTRAST_FLOOR } from '@/lib/theme/contrastWarnings';

/* Reads the preset themes and the danger mix out of global.css and checks what a button paints with them. */

type Rgb = [number, number, number];

const css = readFileSync('src/app/global.css', 'utf8').replace(/\r\n/g, '\n');

const themes = [...css.matchAll(/^(\.dark\.theme-[\w-]+|:root, \.theme-neutral|\.theme-[\w-]+) \{([^}]*)\}/gm)]
   .map(([, selector, body]) => ({
      name: selector,
      isDark: selector.startsWith('.dark'),
      tokens: Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(hsl\([^)]*\))/g)].map(([, key, value]) => [key, parseColorToRgb(value) as Rgb])),
   }))
   .filter((theme) => theme.tokens.background);

/** The percentage of destructive and the token it mixes with, as global.css states them for one mode. */
function dangerMix(isDark: boolean) {
   const rule = css.match(new RegExp(`^\\${isDark ? '.dark' : '.light'} \\{ --danger-mix: color-mix\\(in oklab, var\\(--destructive\\) (\\d+)%, var\\(--([\\w-]+)\\)\\); \\}`, 'm'));
   if (!rule) throw new Error('danger mix not found');
   return { weight: Number(rule[1]) / 100, toward: rule[2] };
}

const toLinear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number) => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));

function toOklab(color: Rgb): Rgb {
   const [r, g, b] = color.map(toLinear);
   const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
   const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
   const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
   return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
   ];
}

function fromOklab([lightness, a, b]: Rgb): Rgb {
   const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
   const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
   const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
   return [
      fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
   ];
}

/** `top` at `alpha` over `base`, in sRGB. */
const mix = (top: Rgb, base: Rgb, alpha: number) => top.map((v, i) => v * alpha + base[i] * (1 - alpha)) as Rgb;
const ratio = (a: Rgb, b: Rgb) => contrastRatio(rgbToHex(...a), rgbToHex(...b));

const SURFACES = ['background', 'card', 'popover'];
// Rest, hover and pressed, as the foreground share of the derived tints.
const STATES = [0, 0.07, 0.13];

describe('control contrast in the preset themes', () => {
   it('covers the four presets in both modes', () => {
      expect(themes).toHaveLength(8);
   });

   it.each(themes)('keeps danger text readable on every surface: $name', ({ isDark, tokens }) => {
      const { weight, toward } = dangerMix(isDark);
      const from = toOklab(tokens.destructive);
      const to = toOklab(tokens[toward]);
      const danger = fromOklab(from.map((v, i) => v * weight + to[i] * (1 - weight)) as Rgb);

      for (const surface of SURFACES) {
         for (const tint of STATES) {
            expect(ratio(danger, mix(tokens.foreground, tokens[surface], tint))).toBeGreaterThanOrEqual(AA_CONTRAST_FLOOR);
         }
      }
   });

   it.each(themes)('keeps a field edge visible on every surface: $name', ({ tokens }) => {
      const share = css.match(/--color-field:\s*var\(--field-edge, color-mix\(in srgb, var\(--border\) (\d+)%, var\(--muted-foreground\)\)\);/);
      if (!share) throw new Error('field mix not found');
      const edge = mix(tokens.border, tokens['muted-foreground'], Number(share[1]) / 100);
      for (const surface of [...SURFACES, 'muted']) {
         expect(ratio(edge, tokens[surface])).toBeGreaterThanOrEqual(3);
      }
   });

   it.each(themes)('keeps the solid destructive readable at rest and on hover: $name', ({ tokens }) => {
      for (const surface of SURFACES) {
         for (const alpha of [1, 0.9]) {
            expect(ratio(tokens['destructive-foreground'], mix(tokens.destructive, tokens[surface], alpha))).toBeGreaterThanOrEqual(AA_CONTRAST_FLOOR);
         }
      }
   });
});
