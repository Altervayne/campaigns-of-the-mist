// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import {
   emptyTagFilter,
   isTagFilterActive,
   matchesTagFilter,
   resolveTaggedCandidates,
   withExcludeToggled,
   withIncludeToggled,
   withMode,
} from './tagFilter';

// -- Type Imports --
import type { TagFilter } from './tagFilter';

/*
 * Unit tests for the pure tag-filter substrate: the empty/active helpers, the in-memory matcher
 * (any/all include, exclude wins, combined), and the DB-path set resolver (union/intersection,
 * exclude union, and missing-tag edges).
 */

/** A filter built from the empty base with the given lanes/mode. */
function filter(partial: Partial<TagFilter>): TagFilter {
   return { ...emptyTagFilter(), ...partial };
}

describe('emptyTagFilter / isTagFilterActive', () => {
   it('starts inert: empty lanes, any mode', () => {
      const empty = emptyTagFilter();
      expect(empty).toEqual({ include: [], mode: 'any', exclude: [] });
      expect(isTagFilterActive(empty)).toBe(false);
   });

   it('is active when either lane is populated, but not for a mode alone', () => {
      expect(isTagFilterActive(filter({ mode: 'all' }))).toBe(false);
      expect(isTagFilterActive(filter({ include: ['a'] }))).toBe(true);
      expect(isTagFilterActive(filter({ exclude: ['a'] }))).toBe(true);
   });
});

describe('withIncludeToggled / withExcludeToggled / withMode', () => {
   it('include toggles a tag on then off, keeping declared order', () => {
      const once = withIncludeToggled(emptyTagFilter(), 'a');
      expect(once.include).toEqual(['a']);
      const twice = withIncludeToggled(withIncludeToggled(once, 'b'), 'a');
      expect(twice.include).toEqual(['b']);
   });

   it('exclude toggles a tag on then off', () => {
      const once = withExcludeToggled(emptyTagFilter(), 'a');
      expect(once.exclude).toEqual(['a']);
      expect(withExcludeToggled(once, 'a').exclude).toEqual([]);
   });

   it('toggling into include drops the tag from exclude', () => {
      const next = withIncludeToggled(filter({ exclude: ['a'] }), 'a');
      expect(next.include).toEqual(['a']);
      expect(next.exclude).toEqual([]);
   });

   it('toggling into exclude drops the tag from include', () => {
      const next = withExcludeToggled(filter({ include: ['a'] }), 'a');
      expect(next.exclude).toEqual(['a']);
      expect(next.include).toEqual([]);
   });

   it('does not mutate the input filter', () => {
      const base = filter({ include: ['a'], exclude: ['b'] });
      withIncludeToggled(base, 'c');
      withExcludeToggled(base, 'a');
      expect(base).toEqual({ include: ['a'], mode: 'any', exclude: ['b'] });
   });

   it('withMode sets the mode and leaves the lanes intact', () => {
      const base = filter({ include: ['a', 'b'] });
      expect(withMode(base, 'all')).toEqual({ include: ['a', 'b'], mode: 'all', exclude: [] });
   });
});

describe('matchesTagFilter', () => {
   it('passes everything when inactive', () => {
      expect(matchesTagFilter([], emptyTagFilter())).toBe(true);
      expect(matchesTagFilter(['a', 'b'], emptyTagFilter())).toBe(true);
   });

   it('any: passes when at least one included tag is present', () => {
      const f = filter({ include: ['a', 'b'], mode: 'any' });
      expect(matchesTagFilter(['a'], f)).toBe(true);
      expect(matchesTagFilter(['b', 'c'], f)).toBe(true);
      expect(matchesTagFilter(['c'], f)).toBe(false);
      expect(matchesTagFilter([], f)).toBe(false);
   });

   it('all: passes only when every included tag is present', () => {
      const f = filter({ include: ['a', 'b'], mode: 'all' });
      expect(matchesTagFilter(['a', 'b'], f)).toBe(true);
      expect(matchesTagFilter(['a', 'b', 'c'], f)).toBe(true);
      expect(matchesTagFilter(['a'], f)).toBe(false);
      expect(matchesTagFilter([], f)).toBe(false);
   });

   it('exclude disqualifies regardless of mode', () => {
      expect(matchesTagFilter(['a'], filter({ exclude: ['a'] }))).toBe(false);
      expect(matchesTagFilter(['b'], filter({ exclude: ['a'] }))).toBe(true);
   });

   it('exclude wins over a satisfied include', () => {
      const f = filter({ include: ['a'], mode: 'any', exclude: ['x'] });
      expect(matchesTagFilter(['a'], f)).toBe(true);
      expect(matchesTagFilter(['a', 'x'], f)).toBe(false);
   });

   it('accepts a Set as well as an array', () => {
      expect(matchesTagFilter(new Set(['a', 'b']), filter({ include: ['a'], mode: 'all' }))).toBe(true);
      expect(matchesTagFilter(new Set(['b']), filter({ include: ['a'], mode: 'all' }))).toBe(false);
   });
});

describe('resolveTaggedCandidates', () => {
   const membersByTag = new Map<string, Set<string>>([
      ['a', new Set(['1', '2', '3'])],
      ['b', new Set(['2', '3', '4'])],
      ['x', new Set(['3', '5'])],
   ]);

   it('returns a null include lane when no include tags', () => {
      const { include, exclude } = resolveTaggedCandidates(emptyTagFilter(), membersByTag);
      expect(include).toBeNull();
      expect(exclude).toEqual(new Set());
   });

   it('any: unions the included tags member sets', () => {
      const { include } = resolveTaggedCandidates(filter({ include: ['a', 'b'], mode: 'any' }), membersByTag);
      expect(include).toEqual(new Set(['1', '2', '3', '4']));
   });

   it('all: intersects the included tags member sets', () => {
      const { include } = resolveTaggedCandidates(filter({ include: ['a', 'b'], mode: 'all' }), membersByTag);
      expect(include).toEqual(new Set(['2', '3']));
   });

   it('exclude unions the excluded tags member sets', () => {
      const { exclude } = resolveTaggedCandidates(filter({ exclude: ['a', 'x'] }), membersByTag);
      expect(exclude).toEqual(new Set(['1', '2', '3', '5']));
   });

   it('resolves both lanes together', () => {
      const { include, exclude } = resolveTaggedCandidates(
         filter({ include: ['a', 'b'], mode: 'any', exclude: ['x'] }),
         membersByTag,
      );
      expect(include).toEqual(new Set(['1', '2', '3', '4']));
      expect(exclude).toEqual(new Set(['3', '5']));
   });

   it('a missing include tag contributes the empty set', () => {
      const any = resolveTaggedCandidates(filter({ include: ['a', 'missing'], mode: 'any' }), membersByTag);
      expect(any.include).toEqual(new Set(['1', '2', '3']));

      const all = resolveTaggedCandidates(filter({ include: ['a', 'missing'], mode: 'all' }), membersByTag);
      expect(all.include).toEqual(new Set());
   });

   it('a missing exclude tag contributes nothing', () => {
      const { exclude } = resolveTaggedCandidates(filter({ exclude: ['missing'] }), membersByTag);
      expect(exclude).toEqual(new Set());
   });

   it('a single include tag yields its own member set for both modes', () => {
      expect(resolveTaggedCandidates(filter({ include: ['a'], mode: 'any' }), membersByTag).include).toEqual(
         new Set(['1', '2', '3']),
      );
      expect(resolveTaggedCandidates(filter({ include: ['a'], mode: 'all' }), membersByTag).include).toEqual(
         new Set(['1', '2', '3']),
      );
   });
});
