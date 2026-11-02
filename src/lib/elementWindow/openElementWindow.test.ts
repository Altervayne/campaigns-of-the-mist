// -- Testing Imports --
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
   canHost: true,
   notify: vi.fn(),
}));

vi.mock('@/lib/elementWindow/elementWindowGate', () => ({ canHostElementWindowsNow: () => mocks.canHost }));
vi.mock('@/lib/elementWindow/elementWindowToasts', () => ({ notifyWindowCapClosed: mocks.notify }));

import { openElementWindow } from './openElementWindow';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

const drawer = (itemId: string) => ({ kind: 'drawerItem', itemId }) as const;
const keys = () => useElementWindowStore.getState().windows.map((entry) => entry.key);

beforeEach(() => {
   mocks.canHost = true;
   mocks.notify.mockClear();
   useElementWindowStore.setState({ windows: [], activeKey: null, flashNonces: {}, undoTargets: {} });
   useTutorialStore.setState({ activeTutorialId: null });
});

describe('openElementWindow', () => {
   it('opens a window and reports it', () => {
      expect(openElementWindow(drawer('a'), { label: 'A' })).toBe(true);
      expect(keys()).toEqual(['drawerItem:a']);
   });

   it('is a no-op while a tutorial runs', () => {
      useTutorialStore.setState({ activeTutorialId: 'tour' });
      expect(openElementWindow(drawer('a'), { label: 'A' })).toBe(false);
      expect(keys()).toEqual([]);
   });

   it('is a no-op below the hosting gate', () => {
      mocks.canHost = false;
      expect(openElementWindow(drawer('a'), { label: 'A' })).toBe(false);
      expect(keys()).toEqual([]);
   });

   it('focuses an existing window without a toast', () => {
      openElementWindow(drawer('a'), { label: 'A' });
      openElementWindow(drawer('b'), { label: 'B' });
      openElementWindow(drawer('a'), { label: 'A' });
      expect(keys()).toEqual(['drawerItem:b', 'drawerItem:a']);
      expect(mocks.notify).not.toHaveBeenCalled();
   });

   it('raises the cap toast with both labels and a reopen that restores the window', () => {
      for (const id of ['a', 'b', 'c', 'd', 'e']) openElementWindow(drawer(id), { label: id.toUpperCase() });
      openElementWindow(drawer('f'), { label: 'F' });
      expect(mocks.notify).toHaveBeenCalledTimes(1);
      const [closed, opened, reopen] = mocks.notify.mock.calls[0] as [string, string, () => void];
      expect([closed, opened]).toEqual(['A', 'F']);
      expect(keys()).not.toContain('drawerItem:a');

      reopen();
      expect(keys()).toContain('drawerItem:a');
   });
});
