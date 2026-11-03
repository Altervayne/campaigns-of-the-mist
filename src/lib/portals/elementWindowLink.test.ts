// -- Library Imports --
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/drawer/drawerRepository', () => ({ getItem: vi.fn() }));
vi.mock('@/lib/elementWindow/openElementWindow', () => ({ openElementWindow: vi.fn() }));
vi.mock('@/lib/elementWindow/elementWindowGate', () => ({ canHostElementWindowsNow: vi.fn() }));
vi.mock('./revealDrawerItem', () => ({ revealDrawerItem: vi.fn(() => Promise.resolve()) }));

import { getItem } from '@/lib/drawer/drawerRepository';
import { openElementWindow } from '@/lib/elementWindow/openElementWindow';
import { canHostElementWindowsNow } from '@/lib/elementWindow/elementWindowGate';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';
import { openLinkedElementWindow, shouldOpenLinkInWindow } from './elementWindowLink';
import { revealDrawerItem } from './revealDrawerItem';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';

const getItemMock = vi.mocked(getItem);
const openWindow = vi.mocked(openElementWindow);
const canHost = vi.mocked(canHostElementWindowsNow);
const reveal = vi.mocked(revealDrawerItem);

const record = (type: string) => ({ id: 'd1', name: 'Rumors', type }) as unknown as DrawerItemRecord;
const anchor = { left: 1, top: 2, right: 3, bottom: 4, width: 2, height: 2 } as DOMRect;

beforeEach(() => {
   vi.clearAllMocks();
   canHost.mockReturnValue(true);
   openWindow.mockReturnValue(true);
   useTutorialStore.setState({ activeTutorialId: null });
});

describe('shouldOpenLinkInWindow', () => {
   it('opens on a plain click when windows can host', () => {
      expect(shouldOpenLinkInWindow()).toBe(true);
      expect(shouldOpenLinkInWindow({ altKey: false })).toBe(true);
   });

   it('reveals on Alt-click, below the hosting gate, and during a tutorial', () => {
      expect(shouldOpenLinkInWindow({ altKey: true })).toBe(false);
      canHost.mockReturnValue(false);
      expect(shouldOpenLinkInWindow()).toBe(false);
      canHost.mockReturnValue(true);
      useTutorialStore.setState({ activeTutorialId: 'some-tutorial' });
      expect(shouldOpenLinkInWindow()).toBe(false);
   });
});

describe('openLinkedElementWindow', () => {
   const onMissing = vi.fn();

   it('opens a window beside the anchor for a hostable type', async () => {
      getItemMock.mockResolvedValue(record('ROLL_TABLE'));
      await openLinkedElementWindow('d1', anchor, { onMissing });
      expect(openWindow).toHaveBeenCalledWith({ kind: 'drawerItem', itemId: 'd1' }, { label: 'Rumors', anchor });
      expect(reveal).not.toHaveBeenCalled();
   });

   it('reveals a type no window can host', async () => {
      getItemMock.mockResolvedValue(record('NOTE'));
      await openLinkedElementWindow('d1', anchor, { onMissing });
      expect(openWindow).not.toHaveBeenCalled();
      expect(reveal).toHaveBeenCalledWith('d1', { onMissing });
   });

   it('reveals when the window could not open', async () => {
      getItemMock.mockResolvedValue(record('JOURNAL'));
      openWindow.mockReturnValue(false);
      await openLinkedElementWindow('d1', null, { onMissing });
      expect(reveal).toHaveBeenCalledWith('d1', { onMissing });
   });

   it('reports a deleted item', async () => {
      getItemMock.mockResolvedValue(undefined);
      await openLinkedElementWindow('d1', anchor, { onMissing });
      expect(onMissing).toHaveBeenCalledOnce();
      expect(openWindow).not.toHaveBeenCalled();
      expect(reveal).not.toHaveBeenCalled();
   });
});
