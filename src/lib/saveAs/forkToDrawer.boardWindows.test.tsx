// @vitest-environment jsdom

// -- Library Imports --
import { useCallback } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

/*
 * Save As of a board whose element window still buffers an edit. The windows close before the fork reads the
 * board, so the edit rides into the fork rather than into the discarded original. A stand-in window body holds
 * the edit in the real debounced buffer and flushes it into the owning board on unmount, as every real body
 * does. Runs against fake-indexeddb.
 */

const mocks = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock('@/lib/elementWindow/elementWindowToasts', () => ({
   notifyOwnerWindowsClosed: mocks.notify,
   notifyWindowCapClosed: vi.fn(),
}));

import { forkBoardToDrawerItem } from './forkToDrawer';
import { useInputDebouncer } from '@/hooks/useInputDebouncer';
import { disposeBoardInstance, getBoardInstanceIds, peekBoardInstance, setActiveBoardInstance } from '@/lib/board/boardStoreRegistry';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { writeBoardCopyData } from '@/lib/elementWindow/boardCopyWriter';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Type Imports --
import type { Board, BoardItem, JournalBoardContent } from '@/lib/types/board';

const journalItem = (): BoardItem => ({
   id: 'j1',
   kind: 'journal',
   x: 0,
   y: 0,
   width: 274,
   height: 660,
   z: 0,
   content: { kind: 'journal', mode: 'copy', data: { id: 'jj', title: 'Ledger', pages: [], bookmarks: [] } },
});

let boardId: string;

/** A window body bound to the journal title through a debounced buffer that flushes on unmount. */
function StandInBody({ windowKey, owner }: { windowKey: string; owner: string }) {
   const journal = (peekBoardInstance(owner)?.getState().items.j1.content as JournalBoardContent | undefined)?.data;
   const commit = useCallback((value: string) => {
      const current = (peekBoardInstance(owner)?.getState().items.j1?.content as JournalBoardContent | undefined)?.data;
      if (current) writeBoardCopyData({ kind: 'boardItem', boardId: owner, itemId: 'j1' }, { ...current, title: value });
   }, [owner]);
   const [value, setValue] = useInputDebouncer(journal?.title ?? '', commit);
   return <input aria-label={windowKey} value={value} onChange={(event) => setValue(event.target.value)} />;
}

function StandInHost() {
   const windows = useElementWindowStore((state) => state.windows);
   return windows.map((entry) => (
      entry.address.kind === 'boardItem' ? <StandInBody key={entry.key} windowKey={entry.key} owner={entry.address.boardId} /> : null
   ));
}

beforeEach(async () => {
   mocks.notify.mockReset();
   await drawerDatabase.boards.clear();
   await drawerDatabase.boardItems.clear();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   useElementWindowStore.setState({ windows: [], activeKey: null, flashNonces: {}, undoTargets: {} });
   await useTabManagerStore.getState().actions.createBoardTab();
   boardId = useTabManagerStore.getState().activeTabId!;
   const board = peekBoardInstance(boardId)!;
   await board.getState().actions.addItem(journalItem());
});

afterEach(async () => {
   cleanup();
   getBoardInstanceIds().forEach((id) => disposeBoardInstance(id));
   setActiveBoardInstance(null);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   await new Promise((resolve) => setTimeout(resolve, 0));
});

describe('forkBoardToDrawerItem with an open element window', () => {
   it('carries the window pending edit into the fork and closes the window once', async () => {
      render(<StandInHost />);
      act(() => {
         useElementWindowStore.getState().actions.open({ kind: 'boardItem', boardId, itemId: 'j1' }, { label: 'Ledger' });
      });
      fireEvent.change(screen.getByLabelText(`boardItem:${boardId}:j1`), { target: { value: 'Ledger of the docks' } });

      let forked: Board | null = null;
      await act(async () => {
         forked = await forkBoardToDrawerItem('drawer-fork');
      });

      expect(forked).not.toBeNull();
      const fork = forked as unknown as Board;
      expect(fork.id).not.toBe(boardId);
      const journal = fork.items.find((item) => item.kind === 'journal')!.content as JournalBoardContent;
      expect(journal.data.title).toBe('Ledger of the docks');
      expect(useElementWindowStore.getState().windows).toEqual([]);
      expect(mocks.notify).toHaveBeenCalledTimes(1);
   });
});
