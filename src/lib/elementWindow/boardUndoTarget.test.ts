// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { boardUndoTarget } from './boardUndoTarget';
import { writeBoardCopyData } from './boardCopyWriter';
import { createBoard } from '@/lib/board/boardRepository';
import { disposeBoardInstance, getOrCreateBoardInstance, peekBoardInstance, setActiveBoardInstance } from '@/lib/board/boardStoreRegistry';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { redoActiveContext, undoActiveContext } from '@/lib/history/undoRouting';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Type Imports --
import type { BoardItem } from '@/lib/types/board';

/*
 * A board copy window undoes on the board that owns the item, through the same router the keyboard uses,
 * while a different board is the active tab. The active board's own history is left alone.
 */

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

let ownerId: string;
let otherId: string;
let owner: ReturnType<typeof getOrCreateBoardInstance>;
let other: ReturnType<typeof getOrCreateBoardInstance>;
let windowKey: string;

const ownerTitle = () => (owner.getState().items.j1.content as { data: { title: string } }).data.title;

beforeEach(async () => {
   await drawerDatabase.boards.clear();
   await drawerDatabase.boardItems.clear();
   ownerId = (await createBoard('Owner')).id;
   otherId = (await createBoard('Other')).id;
   owner = getOrCreateBoardInstance(ownerId);
   other = getOrCreateBoardInstance(otherId);
   await owner.getState().actions.hydrate(ownerId);
   await other.getState().actions.hydrate(otherId);
   await owner.getState().actions.addItem(journalItem());
   await other.getState().actions.addItem({ ...journalItem(), id: 'o1' });
   // Reloading drops the seeding commands, leaving only the edits below to undo.
   await owner.getState().actions.hydrate(ownerId);

   setActiveBoardInstance(otherId);
   const address = { kind: 'boardItem', boardId: ownerId, itemId: 'j1' } as const;
   windowKey = useElementWindowStore.getState().actions.open(address, { label: 'Ledger' }).key;
   useElementWindowStore.getState().actions.registerUndoTarget(windowKey, boardUndoTarget(() => peekBoardInstance(ownerId)));
   useElementWindowStore.getState().actions.setActive(windowKey);
});

afterEach(() => {
   useElementWindowStore.getState().actions.closeAll();
   setActiveBoardInstance(null);
   disposeBoardInstance(ownerId);
   disposeBoardInstance(otherId);
});

describe('board copy window undo', () => {
   it('undoes and redoes on the owning board while another board is active', async () => {
      const otherBefore = other.getState().items;
      writeBoardCopyData({ kind: 'boardItem', boardId: ownerId, itemId: 'j1' }, { id: 'jj', title: 'Edited', pages: [], bookmarks: [] });
      await vi.waitFor(() => expect(owner.getState().canUndo).toBe(true));
      expect(ownerTitle()).toBe('Edited');

      undoActiveContext();
      await vi.waitFor(() => expect(ownerTitle()).toBe('Ledger'));
      expect(other.getState().items).toBe(otherBefore);
      expect(other.getState().canUndo).toBe(true);

      redoActiveContext();
      await vi.waitFor(() => expect(ownerTitle()).toBe('Edited'));
      expect(other.getState().items).toBe(otherBefore);
   });

   it('does nothing once the owning board is gone', () => {
      const target = boardUndoTarget(() => peekBoardInstance('missing'));
      expect(target.canUndo()).toBe(false);
      expect(target.canRedo()).toBe(false);
      expect(() => { target.undo(); target.redo(); }).not.toThrow();
   });
});
