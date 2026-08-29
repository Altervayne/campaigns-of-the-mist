// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { generateKeyBetween } from './fractionalIndex';

/*
 * Unit tests for the fractional-index helper: the invariant is that a generated key
 * sorts strictly between its neighbors, so repeated inserts never need a sibling rewrite.
 */

describe('generateKeyBetween', () => {
   it('generates a key for an empty set (both bounds null)', () => {
      const key = generateKeyBetween(null, null);
      expect(typeof key).toBe('string');
      expect(key.length).toBeGreaterThan(0);
   });

   it('appends after the last key (ascending)', () => {
      let prev = generateKeyBetween(null, null);
      for (let i = 0; i < 50; i += 1) {
         const next = generateKeyBetween(prev, null);
         expect(next > prev).toBe(true);
         prev = next;
      }
   });

   it('inserts before the first key', () => {
      const first = generateKeyBetween(null, null);
      const before = generateKeyBetween(null, first);
      expect(before < first).toBe(true);
   });

   it('inserts strictly between two adjacent keys, repeatedly (no exhaustion)', () => {
      const lo = generateKeyBetween(null, null);
      let hi = generateKeyBetween(lo, null);
      for (let i = 0; i < 50; i += 1) {
         const mid = generateKeyBetween(lo, hi);
         expect(lo < mid).toBe(true);
         expect(mid < hi).toBe(true);
         // Keep subdividing the lower gap - the stress case for running out of room.
         hi = mid;
      }
   });

   it('keeps a full inserted sequence in ascending order', () => {
      const keys = [generateKeyBetween(null, null)];
      // Insert each new key at the front, then at the back, alternately.
      for (let i = 0; i < 20; i += 1) {
         keys.unshift(generateKeyBetween(null, keys[0]));
         keys.push(generateKeyBetween(keys[keys.length - 1], null));
      }
      const sorted = [...keys].sort();
      expect(keys).toEqual(sorted);
      expect(new Set(keys).size).toBe(keys.length); // all distinct
   });

   it('rejects a non-ascending range', () => {
      const a = generateKeyBetween(null, null);
      const b = generateKeyBetween(a, null);
      expect(() => generateKeyBetween(b, a)).toThrow();
      expect(() => generateKeyBetween(a, a)).toThrow();
   });
});
