/*
 * Minimal fractional indexing: string order keys you can generate strictly BETWEEN
 * two neighbors (or before the first / after the last) so reordering never rewrites
 * siblings. Keys sort lexicographically, matching the digit order below.
 *
 * A key is a non-empty string over `DIGITS`, read as the fraction `0.d0 d1 ...` in
 * base `DIGITS.length`. `generateKeyBetween(a, b)` returns a key `m` with `a < m < b`
 * (a `null` bound means "below everything" / "above everything"). Between any two
 * distinct keys there is always room for another, so inserts stay O(1) writes.
 */

/** Ordered digit alphabet; ascending char code, so lexicographic string order matches index order. */
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/**
 * A key strictly between `a` (or the low bound when `''`) and `b` (or the high bound
 * when `null`), read as base-`DIGITS` fractions. Never ends in the zero digit, so a
 * later key can always be placed just below it.
 */
function midpoint(a: string, b: string | null): string {
   const zero = DIGITS[0];

   // Share any common prefix, then find the midpoint of the first differing digit.
   if (b !== null) {
      let common = 0;
      while ((a[common] ?? zero) === b[common]) common += 1;
      if (common > 0) return b.slice(0, common) + midpoint(a.slice(common), b.slice(common));
   }

   const digitA = a.length > 0 ? DIGITS.indexOf(a[0]) : 0;
   const digitB = b !== null ? DIGITS.indexOf(b[0]) : DIGITS.length;

   if (digitB - digitA > 1) {
      // Room between the two digits: land halfway.
      return DIGITS[Math.round((digitA + digitB) / 2)];
   }
   // Adjacent digits: keep `a`'s digit and recurse into the next position, unbounded above.
   return DIGITS[digitA] + midpoint(a.slice(1), null);
}

/**
 * A new order key ordered strictly between `a` and `b`. Pass `null` for `a` to place
 * before the first sibling, `null` for `b` to append after the last, and both `null`
 * for the first key in an empty set. Throws when `a >= b` (a nonsensical range).
 */
export function generateKeyBetween(a: string | null, b: string | null): string {
   if (a !== null && b !== null && a >= b) {
      throw new Error(`Cannot order between ${a} and ${b}: keys are not ascending.`);
   }
   return midpoint(a ?? '', b);
}
