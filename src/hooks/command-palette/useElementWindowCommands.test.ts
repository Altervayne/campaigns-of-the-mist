// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

const gate = { canHost: true };
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/elementWindow/useCanHostElementWindows', () => ({ useCanHostElementWindows: () => gate.canHost }));

import { useElementWindowCommands } from './useElementWindowCommands';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

/*
 * The Windows group gates: Open whenever windows can host and no tutorial runs, Focus from two windows,
 * Close all from one. Below the hosting gate none show.
 */

const ids = () => renderHook(() => useElementWindowCommands()).result.current.map((command) => command.id);

const openWindow = (itemId: string) =>
   useElementWindowStore.getState().actions.open({ kind: 'drawerItem', itemId }, { label: itemId });

beforeEach(() => {
   gate.canHost = true;
   useTutorialStore.setState({ activeTutorialId: null });
   useElementWindowStore.getState().actions.closeAll();
});

afterEach(cleanup);

describe('useElementWindowCommands', () => {
   it('offers only Open when no window is open', () => {
      expect(ids()).toEqual(['openElementWindow']);
   });

   it('adds Close all at one window and Focus at two', () => {
      act(() => { openWindow('a'); });
      expect(ids()).toEqual(['openElementWindow', 'closeElementWindows']);
      act(() => { openWindow('b'); });
      expect(ids()).toEqual(['openElementWindow', 'focusElementWindow', 'closeElementWindows']);
   });

   it('shows nothing below the hosting gate', () => {
      act(() => { openWindow('a'); openWindow('b'); });
      gate.canHost = false;
      expect(ids()).toEqual([]);
   });

   it('drops Open while a tutorial runs', () => {
      useTutorialStore.setState({ activeTutorialId: 'some-tutorial' });
      expect(ids()).toEqual([]);
   });

   it('Close all closes every window', () => {
      act(() => { openWindow('a'); openWindow('b'); });
      const { result } = renderHook(() => useElementWindowCommands());
      act(() => { result.current.find((command) => command.id === 'closeElementWindows')?.action?.(); });
      expect(useElementWindowStore.getState().windows).toHaveLength(0);
   });

   it('routes Open and Focus to their picker pages', () => {
      act(() => { openWindow('a'); openWindow('b'); });
      const commands = renderHook(() => useElementWindowCommands()).result.current;
      expect(commands.map((command) => command.pageId)).toEqual(['openElementWindow', 'focusElementWindow', undefined]);
   });
});
