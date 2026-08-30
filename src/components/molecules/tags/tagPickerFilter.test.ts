// -- Testing Imports --
import { describe, it, expect } from 'vitest';

// -- Unit Under Test --
import { canCreateTag, filterTags, shouldRenderTagRow } from './tagPickerFilter';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';

function tag(name: string, description = ''): Pick<TagRecord, 'name' | 'description'> {
   return { name, description };
}

describe('filterTags', () => {
   const tags = [tag('NPC', 'people to meet'), tag('Location'), tag('Combat encounter')];

   it('returns every tag for a blank query', () => {
      expect(filterTags(tags, '   ')).toHaveLength(3);
   });

   it('matches the name case-insensitively', () => {
      expect(filterTags(tags, 'loc').map((t) => t.name)).toEqual(['Location']);
   });

   it('matches the description too', () => {
      expect(filterTags(tags, 'meet').map((t) => t.name)).toEqual(['NPC']);
   });

   it('requires every whitespace token to match', () => {
      expect(filterTags(tags, 'combat encounter').map((t) => t.name)).toEqual(['Combat encounter']);
      expect(filterTags(tags, 'combat npc')).toHaveLength(0);
   });
});

describe('canCreateTag', () => {
   const tags = [tag('NPC'), tag('Location')];

   it('offers create for a novel non-empty query', () => {
      expect(canCreateTag(tags, 'Faction')).toBe(true);
   });

   it('does not offer create for a blank query', () => {
      expect(canCreateTag(tags, '   ')).toBe(false);
   });

   it('does not offer create when a tag already has that exact name (case/space-insensitive)', () => {
      expect(canCreateTag(tags, '  npc ')).toBe(false);
   });

   it('still offers create when the query only partially matches an existing name', () => {
      expect(canCreateTag(tags, 'NP')).toBe(true);
   });
});

describe('shouldRenderTagRow', () => {
   it('always renders when editable, even with no tags', () => {
      expect(shouldRenderTagRow(true, 0)).toBe(true);
   });

   it('renders read-only only when at least one tag is applied', () => {
      expect(shouldRenderTagRow(false, 0)).toBe(false);
      expect(shouldRenderTagRow(false, 2)).toBe(true);
   });
});
