// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { addOrFocus, hasOpenFor, isOpen, moveToFront, remove, type OpenPlace } from './mapOpenPlaces';

/*
 * The open-windows set, pinned. Front-most is the last element; a focus reorders to the end; a no-op focus /
 * remove returns the same reference so a subscriber never re-renders for nothing.
 */

const poi = (id: string): OpenPlace => ({ kind: 'poi', id });
const region = (id: string): OpenPlace => ({ kind: 'region', id });

describe('map open places', () => {
   it('appends an absent place to the front (last)', () => {
      const list = addOrFocus([], poi('a'));
      const next = addOrFocus(list, region('b'));
      expect(next.map((p) => p.id)).toEqual(['a', 'b']);
   });

   it('moves an existing place to the front on focus', () => {
      const list = [poi('a'), region('b'), poi('c')];
      const next = addOrFocus(list, poi('a'));
      expect(next.map((p) => `${p.kind}:${p.id}`)).toEqual(['region:b', 'poi:c', 'poi:a']);
   });

   it('returns the same reference when focusing the front-most place', () => {
      const list = [poi('a'), poi('b')];
      expect(addOrFocus(list, poi('b'))).toBe(list);
      expect(moveToFront(list, 'poi', 'b')).toBe(list);
   });

   it('returns the same reference when focusing an absent place', () => {
      const list = [poi('a')];
      expect(moveToFront(list, 'poi', 'missing')).toBe(list);
   });

   it('removes a place, keeping order', () => {
      const list = [poi('a'), region('b'), poi('c')];
      expect(remove(list, 'region', 'b').map((p) => p.id)).toEqual(['a', 'c']);
   });

   it('returns the same reference when removing an absent place', () => {
      const list = [poi('a')];
      expect(remove(list, 'region', 'a')).toBe(list); // kind differs: not present
      expect(remove(list, 'poi', 'missing')).toBe(list);
   });

   it('distinguishes membership by kind', () => {
      const list = [poi('x')];
      expect(isOpen(list, 'poi', 'x')).toBe(true);
      expect(isOpen(list, 'region', 'x')).toBe(false);
      expect(hasOpenFor(list, 'poi', 'x')).toBe(true);
   });
});
