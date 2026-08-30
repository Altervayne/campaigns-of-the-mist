// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// -- Component Imports --
import MobileDrawerSearchResults from './MobileDrawerSearchResults';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { DrawerItemSummary } from '@/lib/drawer/drawerRepository';
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * A mobile search row surfaces its summary's tags read-only, sourced from `summary.tagIds` against the
 * in-memory library (no per-row DB read). The row itself is stubbed to expose its `tagRow` slot, so this
 * covers the SummaryTagChips wiring, not the shared list row.
 */

const mocks = vi.hoisted(() => ({
   library: [] as TagRecord[],
}));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// The active library SummaryTagChips resolves ids against.
vi.mock('@/hooks/tags/useActiveTags', () => ({ useActiveTags: () => mocks.library }));

// Expose the row's tag slot so the resolved chips are assertable without the full list row.
vi.mock('@/components/molecules/drawer/DrawerListRow', () => ({
   DrawerListRow: ({ name, tagRow }: { name: string; tagRow?: ReactNode }) => (
      <div data-testid="result-row">
         <span>{name}</span>
         {tagRow}
      </div>
   ),
}));

const tag = (over: Partial<TagRecord> = {}): TagRecord => ({
   id: 'tag-npc',
   name: 'NPC',
   icon: 'user',
   imageAssetHash: null,
   description: '',
   color: null,
   display: 'label',
   order: 'a0',
   deletedAt: null,
   createdAt: 0,
   updatedAt: 0,
   ...over,
});

const summary = (over: Partial<DrawerItemSummary> = {}): DrawerItemSummary => ({
   id: 'result-a',
   name: 'Result A',
   type: 'CHARACTER_CARD',
   game: 'LEGENDS',
   parentFolderId: null,
   createdAt: 0,
   updatedAt: 0,
   cardTypeClass: 'card-type-hero',
   tagIds: [],
   ...over,
});

const renderResults = (results: DrawerItemSummary[] | null) =>
   render(<MobileDrawerSearchResults isSearching={false} results={results} onOpenResultMenu={() => {}} />);

beforeEach(() => {
   mocks.library = [tag()];
});
afterEach(cleanup);

describe('MobileDrawerSearchResults tags', () => {
   it('renders the chips for a result whose summary carries tag ids', () => {
      renderResults([summary({ tagIds: ['tag-npc'] })]);

      expect(screen.getByText('NPC')).toBeTruthy();
   });

   it('stays chip-free for a result with no tag ids', () => {
      renderResults([summary({ tagIds: [] })]);

      expect(screen.getByTestId('result-row')).toBeTruthy();
      expect(screen.queryByText('NPC')).toBeNull();
   });
});
