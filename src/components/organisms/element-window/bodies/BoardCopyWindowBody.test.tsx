// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { BoardCopyItem } from '@/lib/elementWindow/boardCopy';
import type { BoardItem, CardBoardContent } from '@/lib/types/board';
import type { Card } from '@/lib/types/character';

/*
 * A board copy window body writes only to the board that owns the item: a typed edit is one command on that
 * board and undoes there, the last buffered edit lands synchronously when the window closes, a tapped
 * mention mints beside the item while another board is the active tab, and a roll goes through the board's
 * non-undoable cache. The active tab's board is never touched.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('@/components/ui/Scroller', () => ({
   Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
// The menu primitives render inline, so the test drives the window's own wiring rather than Radix.
vi.mock('@/components/ui/dropdown-menu', () => ({
   DropdownMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
   DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
   DropdownMenuContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
   DropdownMenuItem: ({ children, disabled, onSelect }: { children: ReactNode; disabled?: boolean; onSelect?: () => void }) => (
      <button type="button" disabled={disabled} onClick={() => onSelect?.()}>{children}</button>
   ),
}));

import { BoardCopyWindowBody } from './BoardCopyWindowBody';
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { createBoard } from '@/lib/board/boardRepository';
import { disposeBoardInstance, getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { EMBEDDED_CARD_SIZE } from '@/lib/board/embedDrawerItem';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { emptyChallengeDetails } from '@/lib/utils/character';

const CARD_ID = 'card1';
const TABLE_ID = 'table1';
const ADDRESS = (boardId: string, itemId: string) => ({ kind: 'boardItem', boardId, itemId }) as const;

const challengeCard = (): Card => ({
   id: 'c1',
   title: 'Marrow-Hag',
   isFlipped: false,
   cardType: 'CHALLENGE_CARD',
   details: { ...emptyChallengeDetails('LEGENDS'), flavor: 'The mist carries {frightened-2}.' },
});

const cardItem = (): BoardItem => ({
   id: CARD_ID,
   kind: 'card',
   x: 100,
   y: 50,
   width: 274,
   height: 660,
   z: 0,
   content: { kind: 'card', mode: 'copy', data: challengeCard() },
});

const tableItem = (): BoardItem => ({
   id: TABLE_ID,
   kind: 'roll-table',
   x: 600,
   y: 50,
   width: 320,
   height: 300,
   z: 1,
   content: {
      kind: 'roll-table',
      title: 'Threats',
      entries: [
         { id: 'e1', weight: 1, text: 'Wolves' },
         { id: 'e2', weight: 1, text: 'Bandits' },
      ],
      display: 'weight',
   },
});

let ownerId: string;
let otherId: string;
let owner: ReturnType<typeof getOrCreateBoardInstance>;
let other: ReturnType<typeof getOrCreateBoardInstance>;

const ownerItem = (id: string) => owner.getState().items[id] as BoardCopyItem;
const ownerFlavor = () => ((ownerItem(CARD_ID).content as CardBoardContent & { mode: 'copy' }).data as Card).details as { flavor: string };

/** Renders the body the window would, under an outer provider standing in for the active tab. */
function Harness({ itemId, editing }: { itemId: string; editing: boolean }) {
   return (
      <ActiveBoardStoreContext.Provider value={other}>
         <BoardCopyWindowBody
            address={ADDRESS(ownerId, itemId)}
            board={owner}
            item={ownerItem(itemId)}
            readOnly={false}
            editing={editing}
            footprint={itemId === CARD_ID ? EMBEDDED_CARD_SIZE : null}
            actionsSlot={null}
         />
      </ActiveBoardStoreContext.Provider>
   );
}

beforeEach(async () => {
   // Reduced motion settles a roll at once.
   window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
   }) as unknown as typeof window.matchMedia;
   await drawerDatabase.boards.clear();
   await drawerDatabase.boardItems.clear();
   ownerId = (await createBoard('Owner')).id;
   otherId = (await createBoard('Other')).id;
   owner = getOrCreateBoardInstance(ownerId);
   other = getOrCreateBoardInstance(otherId);
   await owner.getState().actions.hydrate(ownerId);
   await other.getState().actions.hydrate(otherId);
   await owner.getState().actions.addItem(cardItem());
   await owner.getState().actions.addItem(tableItem());
   // Reloading drops the seeding commands, so only a window edit can be undone, and leaves the board clean.
   await owner.getState().actions.hydrate(ownerId);
});

afterEach(() => {
   cleanup();
   disposeBoardInstance(ownerId);
   disposeBoardInstance(otherId);
});

describe('BoardCopyWindowBody', () => {
   it('commits a typed edit as one command on the owning board that undoes there', async () => {
      const { unmount } = render(<Harness itemId={CARD_ID} editing />);
      const otherBefore = other.getState().items;

      fireEvent.change(screen.getByPlaceholderText('Common.whatThePlayersSee'), { target: { value: 'Bound to the reeds.' } });
      unmount();
      await waitFor(() => expect(owner.getState().canUndo).toBe(true));

      expect(ownerFlavor().flavor).toBe('Bound to the reeds.');
      await owner.getState().actions.undo();
      expect(ownerFlavor().flavor).toBe('The mist carries {frightened-2}.');
      // One edit session was one command: nothing else is left to undo.
      expect(owner.getState().canUndo).toBe(false);
      expect(other.getState().items).toBe(otherBefore);
      expect(other.getState().canUndo).toBe(false);
   });

   it('holds the last buffered edit on the board as soon as the window unmounts', () => {
      const { unmount } = render(<Harness itemId={CARD_ID} editing />);
      // A board that was never saved loads as unsaved.
      owner.getState().actions.setHasUnsavedChanges(false);

      fireEvent.change(screen.getByPlaceholderText('Common.whatThePlayersSee'), { target: { value: 'Bound to the reeds.' } });
      unmount();

      // Read in the same turn as the unmount: a dirty check right after closing the window must see the edit.
      expect(ownerFlavor().flavor).toBe('Bound to the reeds.');
      expect(owner.getState().hasUnsavedChanges).toBe(true);
   });

   it('mints a tapped mention beside the item on the owning board while another board is active', () => {
      render(<Harness itemId={CARD_ID} editing={false} />);

      const pill = screen.getAllByText((text) => text.includes('frightened'))[0];
      fireEvent.click(pill.closest('button')!);

      const minted = Object.values(owner.getState().items).filter((item) => item.kind === 'tracker');
      expect(minted).toHaveLength(1);
      expect(minted[0].x).toBeGreaterThan(ownerItem(CARD_ID).x);
      expect(Object.values(other.getState().items)).toHaveLength(0);
   });

   it('caches a roll on the owning board without an undo step', async () => {
      render(<Harness itemId={TABLE_ID} editing={false} />);

      fireEvent.click(screen.getByRole('button', { name: /BoardView\.rollTableRoll/ }));

      await waitFor(() => {
         const table = ownerItem(TABLE_ID).content as { lastRoll?: { text: string } | null };
         expect(['Wolves', 'Bandits']).toContain(table.lastRoll?.text);
      });
      expect(owner.getState().canUndo).toBe(false);
      expect(other.getState().canUndo).toBe(false);
   });

   it('commits a table entry edit as one board command', async () => {
      render(<Harness itemId={TABLE_ID} editing />);

      const field = screen.getAllByPlaceholderText('BoardView.rollTableEntryPlaceholder')[0];
      fireEvent.change(field, { target: { value: 'Wolves of the reach' } });
      fireEvent.blur(field);
      await act(async () => { await Promise.resolve(); });
      await waitFor(() => expect(owner.getState().canUndo).toBe(true));

      expect((ownerItem(TABLE_ID).content as { entries: { text: string }[] }).entries[0].text).toBe('Wolves of the reach');
      await owner.getState().actions.undo();
      expect((ownerItem(TABLE_ID).content as { entries: { text: string }[] }).entries[0].text).toBe('Wolves');
      expect(owner.getState().canUndo).toBe(false);
   });
});
