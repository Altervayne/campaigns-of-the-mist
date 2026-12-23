// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

const { dragged } = vi.hoisted(() => ({ dragged: { type: '' } }));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/organisms/dialogs/NewTabDialog', () => ({ NewTabDialog: () => null }));
// A drawer item held over the strip.
vi.mock('@dnd-kit/core', async (importOriginal) => ({
   ...(await importOriginal<typeof import('@dnd-kit/core')>()),
   useDroppable: () => ({
      setNodeRef: () => {},
      isOver: true,
      active: { id: 'item-1', data: { current: { type: 'drawer-item', item: { type: dragged.type } } } },
   }),
}));

// -- Local Imports --
import { TabStrip } from './TabStrip';

beforeAll(() => {
   vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(cleanup);

const isHighlighted = (itemType: string) => {
   dragged.type = itemType;
   const { container } = render(<TabStrip />);
   return container.querySelector('[data-tab-strip]')!.className.includes('ring-primary');
};

describe('the tab strip under a dragged drawer item', () => {
   it.each(['FULL_CHARACTER_SHEET', 'FULL_BOARD', 'NOTE', 'PDF', 'MAP'])('highlights for a %s, which opens as a tab', (itemType) => {
      expect(isHighlighted(itemType)).toBe(true);
   });

   it('stays plain for an item that opens no tab', () => {
      expect(isHighlighted('CHARACTER_CARD')).toBe(false);
   });
});
