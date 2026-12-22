// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createBoard, deleteBoard, getBoard, importBoard, listAllBoardItems, loadBoard } from '@/lib/board/boardRepository';
import { reIdBoardAggregate } from '@/lib/board/reIdBoardAggregate';
import { createBoardStore } from './boardStore';

// -- Type Imports --
import type { BoardItem } from '@/lib/types/board';

/* Edits made right before their board is closed, whose writes land after its rows are deleted, or on top of each other. */

const pin: BoardItem = { id: 'pin-1', kind: 'pin', x: 0, y: 0, width: 10, height: 10, z: 0, content: { kind: 'pin', color: '#ffffff', style: 'ball' } };
const link: BoardItem = {
   id: 'link-1', kind: 'connection', x: 0, y: 0, width: 0, height: 0, z: 1,
   content: { kind: 'connection', from: 'pin-1', to: 'pin-1', style: { color: '#ffffff', width: 2, pathType: 'straight' } },
};

let store: ReturnType<typeof createBoardStore>;
let boardId: string;
const actions = () => store.getState().actions;

beforeEach(async () => {
   await Promise.all([drawerDatabase.boards.clear(), drawerDatabase.boardItems.clear(), drawerDatabase.tagAssignments.clear()]);
   boardId = (await createBoard('Docks')).id;
   store = createBoardStore({ viewportSaveDebounceMs: 5 });
   await actions().hydrate(boardId);
});

describe('a board closed under a write', () => {
   it.each([
      ['grid', () => actions().setGrid({ type: 'lines' })],
      ['background', () => actions().setBackground({ texture: 'paper' })],
   ])('is not brought back by its %s', async (_name, write) => {
      const written = write();
      await Promise.all([written, deleteBoard(boardId)]);
      expect(await getBoard(boardId)).toBeUndefined();
      expect(await actions().flush()).toBe(true);
   });

   it.each([['item', pin], ['connection', link]])('keeps no %s added right before', async (_name, item) => {
      const added = actions().addItem(item);
      await Promise.all([added, deleteBoard(boardId)]);
      expect(await listAllBoardItems()).toEqual([]);
      expect(await actions().flush()).toBe(true);
   });

   it('keeps no item whose delete is undone right before', async () => {
      await actions().addItem(pin);
      await actions().deleteItem('pin-1');
      const deleted = deleteBoard(boardId);
      await Promise.all([deleted, actions().undo()]);
      expect(await listAllBoardItems()).toEqual([]);
   });
});

it('keeps both of two choices made at once, and the camera', async () => {
   actions().setViewport({ x: 5, y: 6, zoom: 2 });
   await Promise.all([actions().setGrid({ type: 'lines' }), actions().setBackground({ texture: 'paper' }), actions().renameBoard('Harbor')]);
   await actions().flush();
   expect(await getBoard(boardId)).toMatchObject({ name: 'Harbor', grid: { type: 'lines' }, background: { texture: 'paper' }, viewport: { x: 5, y: 6, zoom: 2 } });
});

it('still restores a deleted item, and writes every item of an imported copy', async () => {
   await actions().addItem(pin);
   await actions().addItem(link);
   await actions().deleteItem('link-1');
   await actions().undo();
   const board = (await loadBoard(boardId))!;
   expect(board.items.map((item) => item.id)).toEqual(['pin-1', 'link-1']);

   const copy = reIdBoardAggregate(board);
   await importBoard(copy);
   expect((await loadBoard(copy.id))!.items).toHaveLength(2);
});
