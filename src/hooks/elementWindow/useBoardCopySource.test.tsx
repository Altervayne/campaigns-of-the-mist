// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

import { useBoardCopySource } from './useBoardCopySource';
import { createBoard, getItem } from '@/lib/board/boardRepository';
import { disposeBoardInstance, getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { cacheBoardCopyContent, readBoardCopy, writeBoardCopyContent, writeBoardCopyData } from '@/lib/elementWindow/boardCopyWriter';

// -- Type Imports --
import type { BoardCopyAddress } from '@/lib/elementWindow/boardCopy';
import type { BoardItem } from '@/lib/types/board';

/*
 * A board copy window follows its item on the owning board: it reads the item live, turns into a tombstone
 * of the last content when the item is deleted, comes back live on undo, and every write it makes after the
 * item (or the board) is gone is dropped instead of re-creating anything.
 */

const journalItem = (): BoardItem => ({
   id: 'j1',
   kind: 'journal',
   x: 0,
   y: 0,
   width: 274,
   height: 660,
   z: 0,
   content: { kind: 'journal', mode: 'copy', data: { id: 'jj', title: 'Ledger', pages: [{ id: 'p1', text: 'one' }], bookmarks: [] } },
});

let boardId: string;
let board: ReturnType<typeof getOrCreateBoardInstance>;
let address: BoardCopyAddress;

beforeEach(async () => {
   await drawerDatabase.boards.clear();
   await drawerDatabase.boardItems.clear();
   boardId = (await createBoard('Docks')).id;
   board = getOrCreateBoardInstance(boardId);
   await board.getState().actions.hydrate(boardId);
   await board.getState().actions.addItem(journalItem());
   // Reloading drops the seeding command, so the undo stack starts empty.
   await board.getState().actions.hydrate(boardId);
   address = { kind: 'boardItem', boardId, itemId: 'j1' };
});

afterEach(() => {
   cleanup();
   disposeBoardInstance(boardId);
});

describe('useBoardCopySource', () => {
   it('reads the item and the board name live', async () => {
      const { result } = renderHook(() => useBoardCopySource(address));
      expect(result.current.tombstoned).toBe(false);
      expect(result.current.boardName).toBe('Docks');
      expect(result.current.item?.id).toBe('j1');

      await act(async () => { await board.getState().actions.renameBoard('Harbor'); });
      expect(result.current.boardName).toBe('Harbor');
   });

   it('turns into a tombstone of the last content when the item is deleted, and drops later writes', async () => {
      const { result } = renderHook(() => useBoardCopySource(address));
      const lastContent = result.current.item?.content;

      await act(async () => { await board.getState().actions.deleteItem('j1'); });

      expect(result.current.tombstoned).toBe(true);
      expect(result.current.item?.content).toBe(lastContent);
      expect(readBoardCopy(address)).toBeNull();

      const edited = { ...journalItem().content, data: { id: 'jj', title: 'Edited', pages: [], bookmarks: [] } };
      expect(writeBoardCopyContent(address, edited as never)).toBe(false);
      expect(writeBoardCopyData(address, edited.data)).toBe(false);
      expect(cacheBoardCopyContent(address, edited as never)).toBe(false);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(await getItem('j1')).toBeUndefined();
      expect(board.getState().items.j1).toBeUndefined();
   });

   it('turns live again when the delete is undone', async () => {
      const { result } = renderHook(() => useBoardCopySource(address));
      await act(async () => { await board.getState().actions.deleteItem('j1'); });
      expect(result.current.tombstoned).toBe(true);

      await act(async () => { await board.getState().actions.undo(); });

      await waitFor(() => expect(result.current.tombstoned).toBe(false));
      expect(result.current.item?.id).toBe('j1');
   });

   it('drops writes once the board is gone', () => {
      disposeBoardInstance(boardId);
      expect(writeBoardCopyData(address, { id: 'jj', title: 'Late', pages: [], bookmarks: [] })).toBe(false);
      expect(readBoardCopy(address)).toBeNull();
   });

   it('treats a repeat of the stored data as no command', async () => {
      const data = (board.getState().items.j1.content as { data: { title: string } }).data;
      expect(writeBoardCopyData(address, structuredClone(data))).toBe(false);
      expect(board.getState().canUndo).toBe(false);

      expect(writeBoardCopyData(address, { ...data, title: 'Edited' })).toBe(true);
      await waitFor(() => expect(board.getState().canUndo).toBe(true));
   });
});
