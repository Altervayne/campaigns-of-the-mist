// -- Other Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { CREST_PERIOD, crestMask, crestPath } from './mistPaths';

const SEEDS = [0, 1, 2, 3.7, 5.4, 42];

/** The crest points of a path, without the two that close it. */
function crestPoints(seed: number): [number, number][] {
   const points = [...crestPath(seed).matchAll(/[ML]([\d.]+),([\d.-]+)/g)].map((m): [number, number] => [Number(m[1]), Number(m[2])]);
   return points.slice(0, -2);
}

describe('crestPath', () => {
   it.each(SEEDS)('repeats after one period (seed %s)', (seed) => {
      const points = crestPoints(seed);
      const byX = new Map(points);
      expect(points.at(-1)?.[0]).toBe(CREST_PERIOD * 2);
      for (const [x, y] of points) {
         if (x <= CREST_PERIOD) expect(byX.get(x + CREST_PERIOD)).toBe(y);
      }
   });

   it.each(SEEDS)('stays between 0 and 100 (seed %s)', (seed) => {
      for (const [, y] of crestPoints(seed)) {
         expect(y).toBeGreaterThanOrEqual(0);
         expect(y).toBeLessThanOrEqual(100);
      }
   });

   it('gives each seed its own shape', () => {
      expect(crestPath(1)).not.toBe(crestPath(2));
   });
});

describe('crestMask', () => {
   it('puts the crest in the top `rise` px and is solid below it', () => {
      const mask = crestMask(1, 40);
      expect(mask.maskSize).toBe('100% 40px, 100% 100%');
      expect(mask.maskPosition).toBe('0 0, 0 39px');
   });
});
