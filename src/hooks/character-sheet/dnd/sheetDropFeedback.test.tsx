// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string) => key }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));

// -- Store and Hook Imports --
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';
import { createCharacterStore } from '@/lib/stores/characterStore';
import { useCharacterSheetDnD } from '../useCharacterSheetDnD';

// -- Utils Imports --
import { filledCard, filledTracker } from '@/lib/character/componentShapeFixtures';

// -- Type Imports --
import type { DragOverEvent, DragStartEvent } from '@dnd-kit/core';
import type { ReactNode } from 'react';

/* While a drawer component is held, the section highlight and the "can't drop here" overlay say what the drop will do. */

afterEach(cleanup);

describe('the sheet feedback of a drawer component', () => {
   it.each([
      ['a challenge card', 'CHALLENGE_CARD', filledCard('CHALLENGE_CARD', 'LEGENDS'), 'LEGENDS', 'cards'],
      ['a challenge card of another game', 'CHALLENGE_CARD', filledCard('CHALLENGE_CARD', 'OTHERSCAPE'), 'OTHERSCAPE', null],
      ['a card whose item names another game', 'CHARACTER_THEME', filledCard('CHARACTER_THEME', 'LEGENDS'), 'OTHERSCAPE', 'cards'],
      ['a card of another game whose item names this one', 'CHARACTER_THEME', filledCard('CHARACTER_THEME', 'OTHERSCAPE'), 'LEGENDS', null],
      ['a tracker', 'STATUS_TRACKER', filledTracker('STATUS'), 'NEUTRAL', 'trackers'],
   ])('matches the drop for %s', (_what, type, content, game, highlight) => {
      const store = createCharacterStore();
      store.getState().actions.createCharacter('LEGENDS');
      const wrapper = ({ children }: { children: ReactNode }) => <ActiveCharacterStoreContext.Provider value={store}>{children}</ActiveCharacterStoreContext.Provider>;
      const { result } = renderHook(() => useCharacterSheetDnD(), { wrapper });
      const active = { id: 'item', data: { current: { type: 'drawer-item', isDrawer: true, item: { id: 'item', name: 'Item', type, game, content } } }, rect: { current: { initial: null } } };

      act(() => { result.current.handleDragStart({ active, activatorEvent: null } as unknown as DragStartEvent); });
      expect(result.current.isIncompatibleComponentDrag).toBe(highlight === null);

      act(() => { result.current.handleDragOver({ active, over: { id: 'character-sheet-main-drop-zone', data: { current: {} } } } as unknown as DragOverEvent); });
      expect(result.current.sheetHighlight).toBe(highlight);
      expect(result.current.isIncompatibleComponentDrag).toBe(highlight === null);
   });
});
