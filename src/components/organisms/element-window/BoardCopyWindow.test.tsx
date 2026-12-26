// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { HTMLAttributes, ReactNode } from 'react';
import type { BoardItem } from '@/lib/types/board';
import type { StatusTracker } from '@/lib/types/character';

/*
 * A board copy window end to end over the real board registry: it opens as a Copy on the owning board, a tier
 * click lands there as a board command, and its undo target walks that board's history. When the item is
 * deleted the window turns into a read-only tombstone of its last content that can be copied or closed, and
 * it turns live again if the delete is undone.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options?: { name?: string }) => (options?.name ? `${key}:${options.name}` : key) }) }));
vi.mock('react-pop-a-window/styles.css', () => ({}));
vi.mock('react-pop-a-window', async (importOriginal) => ({
   ...(await importOriginal<typeof import('react-pop-a-window')>()),
   PopAWindow: (props: { title: string; rootProps?: HTMLAttributes<HTMLDivElement>; headerActions?: ReactNode; children: ReactNode }) => (
      <div role="dialog" aria-label={props.title} {...props.rootProps}>
         {props.headerActions}
         {props.children}
      </div>
   ),
}));
vi.mock('@/components/ui/Scroller', () => ({
   Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { BoardCopyWindow } from './BoardCopyWindow';
import { createBoard } from '@/lib/board/boardRepository';
import { disposeBoardInstance, getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { elementWindowRootProps } from '@/lib/elementWindow/elementWindowDom';
import type { ElementWindowShellProps } from './ElementWindowFrame';
import type { BoardCopyAddress } from '@/lib/elementWindow/boardCopy';

const shell: ElementWindowShellProps = {
   initialScreen: { x: 100, y: 100 },
   rootProps: elementWindowRootProps('test'),
   focusState: 'front',
   escapeCloses: 'inside',
   zIndex: 45,
   onFocus: () => {},
   onClose: () => {},
};

const bleeding = (): StatusTracker => ({ id: 't1', name: 'bleeding', trackerType: 'STATUS', tiers: [false, false, false, false, false, false] });

const trackerItem = (): BoardItem => ({
   id: 'tracker1',
   kind: 'tracker',
   x: 0,
   y: 0,
   width: 200,
   height: 100,
   z: 0,
   content: { kind: 'tracker', mode: 'copy', data: bleeding() },
});

let boardId: string;
let board: ReturnType<typeof getOrCreateBoardInstance>;
let address: BoardCopyAddress;

function HostedWindow() {
   const entry = useElementWindowStore((state) => state.windows[0]);
   if (!entry || entry.address.kind !== 'boardItem') return null;
   return <BoardCopyWindow windowKey={entry.key} address={entry.address} label={entry.label} shell={shell} />;
}

const windowKey = () => useElementWindowStore.getState().windows[0].key;
const storedTiers = () => ((board.getState().items.tracker1.content as { data: StatusTracker }).data).tiers;

beforeEach(async () => {
   await drawerDatabase.boards.clear();
   await drawerDatabase.boardItems.clear();
   boardId = (await createBoard('Docks')).id;
   board = getOrCreateBoardInstance(boardId);
   await board.getState().actions.hydrate(boardId);
   await board.getState().actions.addItem(trackerItem());
   // Reloading drops the seeding command, so the undo stack starts empty.
   await board.getState().actions.hydrate(boardId);
   useDrawerStore.setState({ pendingItem: null });

   address = { kind: 'boardItem', boardId, itemId: 'tracker1' };
   useElementWindowStore.getState().actions.open(address, { label: 'bleeding' });
});

afterEach(() => {
   cleanup();
   useElementWindowStore.getState().actions.closeAll();
   disposeBoardInstance(boardId);
});

describe('BoardCopyWindow', () => {
   it('opens as a Copy on the owning board, writes to it, and undoes on its history', async () => {
      render(<HostedWindow />);

      expect(screen.getByText('ElementWindow.chip.copy')).toBeTruthy();
      expect(screen.getByText('ElementWindow.owner.board:Docks')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'ElementWindow.mode.edit' })).toBeTruthy();
      expect(screen.queryByText('Common.findInDrawer')).toBeNull();

      fireEvent.click(screen.getByText('3'));
      expect(storedTiers()[2]).toBe(true);
      await waitFor(() => expect(board.getState().canUndo).toBe(true));

      const target = useElementWindowStore.getState().undoTargets[windowKey()];
      expect(target.canUndo()).toBe(true);
      act(() => target.undo());
      await waitFor(() => expect(storedTiers()[2]).toBe(false));
   });

   it('shows the edit fields under the pencil', () => {
      render(<HostedWindow />);
      expect(screen.queryByPlaceholderText('Trackers.statusPlaceholder')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'ElementWindow.mode.edit' }));
      expect(screen.getByPlaceholderText('Trackers.statusPlaceholder')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'ElementWindow.mode.doneEditing' })).toBeTruthy();
   });

   it('turns into a read-only tombstone when the item is deleted, and comes back with it', async () => {
      render(<HostedWindow />);

      await act(async () => { await board.getState().actions.deleteItem('tracker1'); });
      await screen.findByText('ElementWindow.chip.sourceRemoved');
      expect(screen.getByText('ElementWindow.banner.sourceRemoved')).toBeTruthy();
      expect(screen.getByText('bleeding')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'ElementWindow.mode.edit' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Common.close' })).toBeTruthy();
      expect(useElementWindowStore.getState().undoTargets[windowKey()]).toBeUndefined();

      // A tier click on the tombstone reaches no board and brings nothing back.
      fireEvent.click(screen.getByText('3'));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(board.getState().items.tracker1).toBeUndefined();

      fireEvent.click(screen.getByRole('button', { name: /ElementWindow\.saveCopy/ }));
      await waitFor(() => expect(useDrawerStore.getState().pendingItem).not.toBeNull());
      expect((useDrawerStore.getState().pendingItem!.content as StatusTracker).name).toBe('bleeding');

      await act(async () => { await board.getState().actions.undo(); });
      await screen.findByText('ElementWindow.chip.copy');
      expect(useElementWindowStore.getState().undoTargets[windowKey()]).toBeDefined();
   });
});
