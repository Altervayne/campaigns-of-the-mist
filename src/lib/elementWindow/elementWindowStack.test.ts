// -- Testing Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { addOrFocus, moveToFront, remove, removeWhere, type StackEntry } from './elementWindowStack';

/*
 * The open-windows list, pinned. Front-most is the last element; focus reorders to the end; a no-op returns
 * the same reference; the cap evicts the oldest-opened window that is neither protected nor new.
 */

const entry = (key: string, openedAt: number): StackEntry => ({ key, openedAt });
const keys = (list: StackEntry[]) => list.map((item) => item.key);

describe('addOrFocus', () => {
   it('appends an absent entry to the front without evicting under the cap', () => {
      const { list, evicted } = addOrFocus([entry('a', 1)], entry('b', 2), 5, null);
      expect(keys(list)).toEqual(['a', 'b']);
      expect(evicted).toBeNull();
   });

   it('moves an existing entry to the front instead of duplicating it', () => {
      const list = [entry('a', 1), entry('b', 2), entry('c', 3)];
      const result = addOrFocus(list, entry('a', 9), 3, null);
      expect(keys(result.list)).toEqual(['b', 'c', 'a']);
      expect(result.evicted).toBeNull();
   });

   it('keeps the reference when the existing entry is already front', () => {
      const list = [entry('a', 1), entry('b', 2)];
      expect(addOrFocus(list, entry('b', 9), 2, null).list).toBe(list);
   });

   it('evicts the oldest-opened entry past the cap, not the oldest in stack order', () => {
      // 'a' was opened first but focused last, so it sits at the front; 'b' is the oldest below it.
      const list = [entry('b', 2), entry('c', 3), entry('a', 1)];
      const { list: next, evicted } = addOrFocus(list, entry('d', 4), 3, 'x');
      expect(evicted?.key).toBe('a');
      expect(keys(next)).toEqual(['b', 'c', 'd']);
   });

   it('never evicts the protected entry', () => {
      const list = [entry('a', 1), entry('b', 2), entry('c', 3)];
      const { list: next, evicted } = addOrFocus(list, entry('d', 4), 3, 'a');
      expect(evicted?.key).toBe('b');
      expect(keys(next)).toEqual(['a', 'c', 'd']);
   });

   it('never evicts the new entry', () => {
      const list = [entry('a', 5), entry('b', 6)];
      const { list: next, evicted } = addOrFocus(list, entry('c', 1), 2, 'b');
      expect(evicted?.key).toBe('a');
      expect(keys(next)).toEqual(['b', 'c']);
   });

   it('evicts nothing when every entry is protected', () => {
      const { list, evicted } = addOrFocus([entry('a', 1)], entry('b', 2), 1, 'a');
      expect(evicted).toBeNull();
      expect(keys(list)).toEqual(['a', 'b']);
   });
});

describe('moveToFront', () => {
   it('returns the same reference when absent or already front', () => {
      const list = [entry('a', 1), entry('b', 2)];
      expect(moveToFront(list, 'b')).toBe(list);
      expect(moveToFront(list, 'zzz')).toBe(list);
   });
});

describe('remove', () => {
   it('drops one entry and keeps the reference when absent', () => {
      const list = [entry('a', 1), entry('b', 2)];
      expect(keys(remove(list, 'a'))).toEqual(['b']);
      expect(remove(list, 'zzz')).toBe(list);
   });
});

describe('removeWhere', () => {
   it('returns exactly the removed entries and the remainder', () => {
      const list = [entry('a', 1), entry('b', 2), entry('c', 3)];
      const { list: next, removed } = removeWhere(list, (item) => item.key !== 'b');
      expect(keys(removed)).toEqual(['a', 'c']);
      expect(keys(next)).toEqual(['b']);
   });

   it('keeps the reference when nothing matches', () => {
      const list = [entry('a', 1)];
      const result = removeWhere(list, () => false);
      expect(result.list).toBe(list);
      expect(result.removed).toEqual([]);
   });
});
