// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { getNote, importNote } from '@/lib/notes/noteRepository';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { openEntityTab } from './openEntityTab';

// -- Type Imports --
import type { Board } from '@/lib/types/board';
import type { OpenEntityDeps } from './openEntityTab';

/* Following a link to a note or a board: focus an open tab, reopen a closed item, report a dead one. */

const makeDeps = () => {
   const calls: string[] = [];
   const deps = {
      actions: {
         setActiveTab: vi.fn(() => { calls.push('focus'); }),
         openNoteTab: vi.fn(async () => { calls.push('open'); }),
         openBoardTab: vi.fn(async () => {
            await new Promise((resolve) => setTimeout(resolve, 5));
            calls.push('open');
         }),
      } as unknown as OpenEntityDeps['actions'],
      onMissing: vi.fn(),
      onNavigated: vi.fn(() => { calls.push('navigated'); }),
   };
   return { calls, deps };
};

beforeEach(async () => {
   await Promise.all([drawerDatabase.notes, drawerDatabase.boards, drawerDatabase.boardItems, drawerDatabase.items].map((table) => table.clear()));
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});

afterEach(() => useTabManagerStore.setState({ openTabs: [], activeTabId: null }));

describe('a link to a note', () => {
   it('focuses an open tab and leaves its row alone', async () => {
      await importNote({ id: 'n1', title: 'T', body: 'B' }, null);
      const before = await getNote('n1');
      useTabManagerStore.setState({ openTabs: [{ id: 'n1', type: 'note' }], activeTabId: null });

      const { calls, deps } = makeDeps();
      await openEntityTab('note', 'n1', deps);
      expect(calls).toEqual(['focus', 'navigated']);
      expect(await getNote('n1')).toEqual(before);
   });

   it('records the jump, then opens a closed note', async () => {
      await importNote({ id: 'n1', title: 'T', body: 'B' }, 'item-1');
      const { calls, deps } = makeDeps();
      await openEntityTab('note', 'n1', deps);
      await vi.waitFor(() => expect(calls).toEqual(['navigated', 'open']));
      expect(await getNote('n1')).toMatchObject({ body: 'B', drawerItemId: 'item-1' });
   });

   it('reports a note that no longer exists', async () => {
      const { calls, deps } = makeDeps();
      await openEntityTab('note', 'gone', deps);
      expect(deps.onMissing).toHaveBeenCalledOnce();
      expect(calls).toEqual([]);
   });
});

describe('a link to a board', () => {
   const board: Board = { id: 'b1', name: 'Docks', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: 'item-1', nextLayerSeq: 1, items: [] };

   it('focuses an open tab', async () => {
      await importBoard(board);
      useTabManagerStore.setState({ openTabs: [{ id: 'b1', type: 'board' }], activeTabId: null });
      const { calls, deps } = makeDeps();
      await openEntityTab('board', 'b1', deps);
      expect(calls).toEqual(['focus', 'navigated']);
   });

   it('opens a board from its row, then records the jump', async () => {
      await importBoard(board);
      const { calls, deps } = makeDeps();
      await openEntityTab('board', 'b1', deps);
      expect(calls).toEqual(['open', 'navigated']);
   });

   it('restores a closed board from the drawer, then records the jump', async () => {
      await drawerDatabase.items.put({
         id: 'item-1', parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'NEUTRAL', type: 'FULL_BOARD', name: 'Docks', createdAt: 0, updatedAt: 0, content: board,
      });
      const { calls, deps } = makeDeps();
      await openEntityTab('board', 'b1', deps);
      expect(calls).toEqual(['open', 'navigated']);
      expect(await loadBoard('b1')).toMatchObject({ name: 'Docks', drawerItemId: 'item-1' });
   });

   it('reports a board that no longer exists', async () => {
      const { calls, deps } = makeDeps();
      await openEntityTab('board', 'gone', deps);
      expect(deps.onMissing).toHaveBeenCalledOnce();
      expect(calls).toEqual([]);
   });
});
