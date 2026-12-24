// -- Type Imports --
import type { CSSProperties } from 'react';

/*
 * The crest line of a mist bank: a sum of whole-number harmonics, so it repeats exactly every period. A path
 * holds two periods, and a layer twice the width of its box scrolls by one of them without a seam.
 */

export const CREST_PERIOD = 1200;
const STEP = 20;
/** `[cycles per period, share of the swing]`. */
const HARMONICS = [[1, 0.5], [2, 0.3], [3, 0.2], [5, 0.07]] as const;

/** Two periods of a crest between 0 and 100, closed down to 100. The seed picks the shape. */
export function crestPath(seed: number): string {
   const waves = HARMONICS.map(([cycles, share], i) => ({ cycles, share, phase: (seed * (i + 1) * 2.399) % (Math.PI * 2) }));
   let path = '';
   for (let x = 0; x <= CREST_PERIOD * 2; x += STEP) {
      const at = (x % CREST_PERIOD) / CREST_PERIOD;
      const swing = waves.reduce((sum, { cycles, share, phase }) => sum + share * Math.sin(2 * Math.PI * cycles * at + phase), 0);
      path += `${x === 0 ? 'M' : 'L'}${x},${(50 + 44 * swing).toFixed(1)}`;
   }
   return `${path}L${CREST_PERIOD * 2},100L0,100Z`;
}

const maskUrls = new Map<number, string>();

function crestMaskUrl(seed: number): string {
   let url = maskUrls.get(seed);
   if (url === undefined) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CREST_PERIOD * 2} 100" preserveAspectRatio="none"><path d="${crestPath(seed)}"/></svg>`;
      url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
      maskUrls.set(seed, url);
   }
   return url;
}

/** Masks a box of any height: the crest in its top `rise` px, solid from there down. */
export function crestMask(seed: number, rise: number): CSSProperties {
   const image = `${crestMaskUrl(seed)}, linear-gradient(black, black)`;
   const position = `0 0, 0 ${rise - 1}px`;
   const size = `100% ${rise}px, 100% 100%`;
   return {
      maskImage: image,
      WebkitMaskImage: image,
      maskPosition: position,
      WebkitMaskPosition: position,
      maskSize: size,
      WebkitMaskSize: size,
      maskRepeat: 'no-repeat',
      WebkitMaskRepeat: 'no-repeat',
   };
}
