// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { BoardCopyItem } from '@/lib/elementWindow/boardCopy';
import type { BoardItem } from '@/lib/types/board';
import type { Card } from '@/lib/types/character';

/*
 * The board tab's close flow over the real tab manager, board registry and a real board copy window body
 * (fake-indexeddb). A card copy window holds a typed edit in its debounced buffer on a clean board. Closing
 * the tab unmounts the board's windows first, so the edit reaches the board before the dirty check: the
 * warning appears, cancelling keeps the tab with its windows closed and offers Reopen, confirming closes the
 * tab and reports the windows once.
 */

const mocks = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('@/components/ui/Scroller', () => ({
   Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/lib/elementWindow/elementWindowGate', () => ({ canHostElementWindowsNow: () => true }));
vi.mock('@/lib/elementWindow/elementWindowToasts', () => ({
   notifyOwnerWindowsClosed: mocks.notify,
   notifyWindowCapClosed: vi.fn(),
}));

import { BoardTab } from './BoardTab';
import { BoardCopyWindowBody } from '@/components/organisms/element-window/bodies/BoardCopyWindowBody';
import { disposeBoardInstance, getBoardInstanceIds, peekBoardInstance, setActiveBoardInstance } from '@/lib/board/boardStoreRegistry';
import { EMBEDDED_CARD_SIZE } from '@/lib/board/embedDrawerItem';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { emptyChallengeDetails } from '@/lib/utils/character';

const challengeCard = (): Card => ({
   id: 'c1',
   title: 'Marrow-Hag',
   isFlipped: false,
   cardType: 'CHALLENGE_CARD',
   details: { ...emptyChallengeDetails('LEGENDS'), flavor: 'The mist carries.' },
});

const cardItem = (): BoardItem => ({
   id: 'card1',
   kind: 'card',
   x: 0,
   y: 0,
   width: 274,
   height: 660,
   z: 0,
   content: { kind: 'card', mode: 'copy', data: challengeCard() },
});

let boardId: string;

const keys = () => useElementWindowStore.getState().windows.map((entry) => entry.key);
const flavor = () => {
   const content = peekBoardInstance(boardId)!.getState().items.card1.content as { data: Card };
   return (content.data.details as { flavor: string }).flavor;
};

/** Renders a real board copy body for every window the board owns. */
function WindowHost() {
   const windows = useElementWindowStore((state) => state.windows);
   return windows.map((entry) => {
      if (entry.address.kind !== 'boardItem') return <div key={entry.key} />;
      const board = peekBoardInstance(entry.address.boardId) ?? null;
      const item = board?.getState().items[entry.address.itemId] as BoardCopyItem | undefined;
      if (!board || !item) return <div key={entry.key} />;
      return (
         <BoardCopyWindowBody
            key={entry.key}
            address={entry.address}
            board={board}
            item={item}
            readOnly={false}
            editing
            footprint={EMBEDDED_CARD_SIZE}
            actionsSlot={null}
         />
      );
   });
}

function TabStrip() {
   const tabs = useTabManagerStore((state) => state.openTabs);
   return tabs.map((tab) => <BoardTab key={tab.id} tab={tab} isActive={false} />);
}

function openCardWindow() {
   act(() => {
      useElementWindowStore.getState().actions.open({ kind: 'boardItem', boardId, itemId: 'card1' }, { label: 'Marrow-Hag' });
   });
}

function typeInWindow() {
   fireEvent.change(screen.getByPlaceholderText('Common.whatThePlayersSee'), { target: { value: 'Bound to the reeds.' } });
}

const isOpen = () => useTabManagerStore.getState().openTabs.some((tab) => tab.id === boardId);

/** Clicks close and waits for the check to settle: the tab closes or its warning opens. */
async function clickClose(): Promise<void> {
   fireEvent.click(screen.getByLabelText('Tabs.closeTab'));
   await waitFor(() => expect(!isOpen() || screen.queryByRole('alertdialog') !== null).toBe(true));
}

beforeEach(async () => {
   mocks.notify.mockClear();
   await drawerDatabase.boards.clear();
   await drawerDatabase.boardItems.clear();
   await drawerDatabase.items.clear();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null, pendingCloseTabId: null });
   useElementWindowStore.setState({ windows: [], activeKey: null, flashNonces: {}, undoTargets: {} });
   await useTabManagerStore.getState().actions.createBoardTab();
   boardId = useTabManagerStore.getState().activeTabId!;
   const board = peekBoardInstance(boardId)!;
   await board.getState().actions.addItem(cardItem());
   // Reloading a board that matches its drawer item leaves it clean with the card on it.
   const saved = { ...(await loadBoard(boardId))!, drawerItemId: 'drawer-b' };
   await drawerDatabase.items.put({
      id: 'drawer-b', parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'NEUTRAL', type: 'FULL_BOARD', name: 'New Board',
      createdAt: 0, updatedAt: 0, content: saved,
   });
   await importBoard(saved);
   await board.getState().actions.hydrate(boardId);
});

afterEach(async () => {
   cleanup();
   getBoardInstanceIds().forEach((id) => disposeBoardInstance(id));
   setActiveBoardInstance(null);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   await new Promise((resolve) => setTimeout(resolve, 0));
});

function renderWorkspace() {
   return render(
      <DndContext>
         <WindowHost />
         <TabStrip />
      </DndContext>,
   );
}

describe('BoardTab close with an element window', () => {
   it('flushes a pending window edit before the dirty check, so a clean board asks first', async () => {
      renderWorkspace();
      openCardWindow();
      typeInWindow();
      expect(peekBoardInstance(boardId)!.getState().hasUnsavedChanges).toBe(false);

      await clickClose();

      expect(flavor()).toBe('Bound to the reeds.');
      expect(peekBoardInstance(boardId)!.getState().hasUnsavedChanges).toBe(true);
      expect(screen.getByRole('alertdialog')).toBeTruthy();
      expect(isOpen()).toBe(true);
      expect(keys()).toEqual([]);
      expect(mocks.notify).not.toHaveBeenCalled();
   });

   it('cancel keeps the board with its windows closed, and Reopen restores them', async () => {
      renderWorkspace();
      openCardWindow();
      typeInWindow();
      await clickClose();

      fireEvent.click(screen.getByText('Common.cancel'));

      expect(isOpen()).toBe(true);
      expect(mocks.notify).toHaveBeenCalledTimes(1);
      const [count, owner, reopen] = mocks.notify.mock.calls[0] as [number, unknown, () => void];
      expect([count, owner]).toEqual([1, { kind: 'board', name: 'New Board' }]);

      act(() => reopen());
      expect(keys()).toEqual([`boardItem:${boardId}:card1`]);
   });

   it('closes a clean board at once and reports its windows', async () => {
      renderWorkspace();
      openCardWindow();

      await clickClose();

      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(isOpen()).toBe(false);
      expect(mocks.notify.mock.calls).toEqual([[1, { kind: 'board', name: 'New Board' }]]);
   });

   it('confirm closes the tab and reports the windows once', async () => {
      renderWorkspace();
      openCardWindow();
      typeInWindow();
      await clickClose();

      fireEvent.click(screen.getByText('Tabs.closeTabDialog.closeWithoutSaving'));

      expect(isOpen()).toBe(false);
      expect(peekBoardInstance(boardId)).toBeUndefined();
      expect(mocks.notify.mock.calls).toEqual([[1, { kind: 'board', name: 'New Board' }]]);
   });
});
