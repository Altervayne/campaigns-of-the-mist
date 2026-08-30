// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// -- Component Imports --
import MobileDrawerItem from './MobileDrawerItem';

// -- Type Imports --
import type { DrawerItem, DrawerItemContent } from '@/lib/types/drawer';
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * Both mobile browse shapes surface a drawer item's applied tags read-only: compact renders the real
 * DrawerListTagRow inside the name column (glyph-indent off, so chips align with the name), rich passes
 * `tags="show"` down to the shared preview card. Neither carries an apply "+".
 *
 * The tag source is stubbed at the hook / preview seam, so this covers this component's own wiring, not
 * the chip primitives (they have their own coverage). The DnD wrapper is stubbed so no DndContext is needed.
 */

const mocks = vi.hoisted(() => ({
   tags: [] as TagRecord[],
   previewProps: null as Record<string, unknown> | null,
}));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// Stub the DnD wrapper: no DndContext, just the render-prop contract with inert drag props.
vi.mock('@/components/dnd', () => ({
   Sortable: ({ children }: { children: (p: { dragAttributes: object; dragListeners: object; isBeingDragged: boolean }) => React.ReactNode }) =>
      children({ dragAttributes: {}, dragListeners: {}, isBeingDragged: false }),
   DragStaticWrapper: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Feed the compact DrawerListTagRow (and the rich card's row) a fixed applied-tag list, off Dexie.
vi.mock('@/hooks/tags/useEntityTags', () => ({
   useEntityTags: () => ({ tags: mocks.tags, toggle: vi.fn(), assign: vi.fn(), unassign: vi.fn() }),
}));

// Capture what the rich branch hands the preview, so the `tags="show"` wiring is assertable without the organism.
vi.mock('@/components/organisms/drawer/DrawerItemPreview', () => ({
   DrawerItemPreview: (props: Record<string, unknown>) => {
      mocks.previewProps = props;
      return <div data-testid="item-preview">{(props.item as DrawerItem).name}</div>;
   },
}));

const item: DrawerItem = {
   id: 'item-a',
   name: 'Item A',
   game: 'LEGENDS',
   type: 'CHARACTER_CARD',
   content: { id: 'content-a' } as unknown as DrawerItemContent,
};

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

const renderItem = (isCompact: boolean) =>
   render(<MobileDrawerItem item={item} isCompact={isCompact} onLongPress={() => {}} isLeftHanded={false} />);

beforeEach(() => {
   mocks.tags = [];
   mocks.previewProps = null;
});
afterEach(cleanup);

describe('MobileDrawerItem compact tags', () => {
   it('renders the applied tag chips under the name', () => {
      mocks.tags = [tag()];
      renderItem(true);

      expect(screen.getByText('NPC')).toBeTruthy();
   });

   it('stays chip-free when the item has no tags', () => {
      renderItem(true);

      expect(screen.queryByText('NPC')).toBeNull();
   });
});

describe('MobileDrawerItem rich tags', () => {
   it('shows read-only chips on the preview card, never the apply affordance', () => {
      renderItem(false);

      expect(screen.getByTestId('item-preview')).toBeTruthy();
      expect(mocks.previewProps?.tags).toBe('show');
   });
});
