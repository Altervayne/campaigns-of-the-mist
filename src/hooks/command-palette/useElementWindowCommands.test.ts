// @vitest-environment jsdom

// -- Testing Imports --
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

const gate = { canHost: true };
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/elementWindow/useCanHostElementWindows', () => ({ useCanHostElementWindows: () => gate.canHost }));

import { useElementWindowCommands } from './useElementWindowCommands';
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { createBoardStore } from '@/lib/stores/boardStore';
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { BoardItem } from '@/lib/types/board';

/*
 * The Windows group gates: Open and Pop out card whenever windows can host and no tutorial runs (Pop out card
 * scoped to a character tab), Open selection on a board with one window-capable item selected, Focus from two
 * windows, Close all from one. Below the hosting gate none show.
 */

const ids = () => renderHook(() => useElementWindowCommands()).result.current.map((command) => command.id);

const openWindow = (itemId: string) =>
   useElementWindowStore.getState().actions.open({ kind: 'drawerItem', itemId }, { label: itemId });

beforeEach(() => {
   gate.canHost = true;
   useTutorialStore.setState({ activeTutorialId: null });
   useAppGeneralStateStore.setState({ pendingBoardAction: null });
   useElementWindowStore.getState().actions.closeAll();
});

afterEach(cleanup);

describe('useElementWindowCommands', () => {
   it('offers only Open and Pop out card when no window is open', () => {
      expect(ids()).toEqual(['openElementWindow', 'popOutCard']);
   });

   it('scopes Pop out card to a character tab', () => {
      const commands = renderHook(() => useElementWindowCommands()).result.current;
      expect(commands.find((command) => command.id === 'popOutCard')?.scope).toBe('character');
   });

   it('adds Close all at one window and Focus at two', () => {
      act(() => { openWindow('a'); });
      expect(ids()).toEqual(['openElementWindow', 'popOutCard', 'closeElementWindows']);
      act(() => { openWindow('b'); });
      expect(ids()).toEqual(['openElementWindow', 'popOutCard', 'focusElementWindow', 'closeElementWindows']);
   });

   it('shows nothing below the hosting gate', () => {
      act(() => { openWindow('a'); openWindow('b'); });
      gate.canHost = false;
      expect(ids()).toEqual([]);
   });

   it('drops Open and Pop out card while a tutorial runs', () => {
      useTutorialStore.setState({ activeTutorialId: 'some-tutorial' });
      expect(ids()).toEqual([]);
   });

   it('Close all closes every window', () => {
      act(() => { openWindow('a'); openWindow('b'); });
      const { result } = renderHook(() => useElementWindowCommands());
      act(() => { result.current.find((command) => command.id === 'closeElementWindows')?.action?.(); });
      expect(useElementWindowStore.getState().windows).toHaveLength(0);
   });

   it('routes Open, Pop out card and Focus to their picker pages', () => {
      act(() => { openWindow('a'); openWindow('b'); });
      const commands = renderHook(() => useElementWindowCommands()).result.current;
      expect(commands.map((command) => command.pageId)).toEqual(['openElementWindow', 'popOutCard', 'focusElementWindow', undefined]);
   });

   describe('Open selection in window', () => {
      const trackerItem = (id: string): BoardItem => ({
         id,
         kind: 'tracker',
         x: 0,
         y: 0,
         width: 10,
         height: 10,
         z: 0,
         content: { kind: 'tracker', mode: 'copy', data: { id: 't', name: 'x', trackerType: 'STATUS', tiers: [] } },
      });
      const postIt = (id: string): BoardItem => ({ ...trackerItem(id), kind: 'post-it', content: { kind: 'post-it', mode: 'copy', data: { id: 'p', text: '' } } });

      /** The commands as seen from a board tab whose selection is `selected`. */
      const withBoard = (selected: string[]) => {
         const board = createBoardStore();
         board.setState({ items: { a: trackerItem('a'), b: trackerItem('b'), p: postIt('p') }, selectedIds: new Set(selected) });
         const wrapper = ({ children }: { children: ReactNode }) => createElement(ActiveBoardStoreContext.Provider, { value: board }, children);
         return { board, hook: renderHook(() => useElementWindowCommands(), { wrapper }) };
      };

      it('is offered for one selected copy, scoped to a board, and requests the board action', () => {
         const { hook } = withBoard(['a']);
         const command = hook.result.current.find((entry) => entry.id === 'openSelectionInWindow');
         expect(command?.scope).toBe('board');

         act(() => { command?.action?.(); });
         expect(useAppGeneralStateStore.getState().pendingBoardAction).toBe('openSelectionInWindow');
      });

      it('is absent for no selection, several, or an item that has no window', () => {
         for (const selected of [[], ['a', 'b'], ['p']]) {
            const { hook } = withBoard(selected);
            expect(hook.result.current.map((entry) => entry.id)).not.toContain('openSelectionInWindow');
            hook.unmount();
         }
      });

      it('follows the selection live', () => {
         const { board, hook } = withBoard([]);
         expect(hook.result.current.map((entry) => entry.id)).not.toContain('openSelectionInWindow');
         act(() => board.setState({ selectedIds: new Set(['a']) }));
         expect(hook.result.current.map((entry) => entry.id)).toContain('openSelectionInWindow');
      });

      it('is dropped while a tutorial runs', () => {
         useTutorialStore.setState({ activeTutorialId: 'some-tutorial' });
         const { hook } = withBoard(['a']);
         expect(hook.result.current).toEqual([]);
      });
   });
});
