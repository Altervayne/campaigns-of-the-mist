// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import * as repository from './boardRepository';
import { createCompoundCommand, createDeleteItemCommand } from './boardCommands';
import { assignTag, listAssignmentsForEntities } from '@/lib/tags/tagRepository';

// -- Type Imports --
import type { BoardItemRecord } from './boardRecords';

/*
 * A board item's tag assignments are reaped when the item is deleted and restored when the
 * delete is undone, so a deleted-then-undone item comes back carrying its tags. Runs the real
 * command against fake-indexeddb through the repository, the same path the store's single- and
 * multi-delete funnel through.
 */

/** A minimal post-it record to hang assignments on; content is opaque to the delete path. */
function makeItem(id: string, boardId: string, z: number): BoardItemRecord {
   return {
      id,
      boardId,
      kind: 'post-it',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      z,
      content: { kind: 'post-it', mode: 'copy', data: { id: 'n1', text: id } },
   };
}

beforeEach(async () => {
   await drawerDatabase.boards.clear();
   await drawerDatabase.boardItems.clear();
   await drawerDatabase.tags.clear();
   await drawerDatabase.tagAssignments.clear();
});

describe('createDeleteItemCommand tag reaping', () => {
   it('reaps a deleted item\'s boardElement assignments, and undo restores them onto the same id', async () => {
      const board = await repository.createBoard('Board');
      await repository.addItem(makeItem('item-1', board.id, 0));
      await assignTag('boardElement', 'item-1', 'tag-a');
      await assignTag('boardElement', 'item-1', 'tag-b');

      const command = createDeleteItemCommand('item-1');
      await command.do();

      expect(await repository.getItem('item-1')).toBeUndefined();
      expect(await listAssignmentsForEntities('boardElement', ['item-1'])).toEqual([]);

      await command.undo();

      expect(await repository.getItem('item-1')).toBeDefined();
      const restored = await listAssignmentsForEntities('boardElement', ['item-1']);
      expect(restored.map((row) => row.tagId).sort()).toEqual(['tag-a', 'tag-b']);
   });

   it('multi-delete (compound of per-item commands) reaps every tagged item, and undo restores all', async () => {
      const board = await repository.createBoard('Board');
      await repository.addItem(makeItem('a', board.id, 0));
      await repository.addItem(makeItem('b', board.id, 1));
      await assignTag('boardElement', 'a', 'tag-a');
      await assignTag('boardElement', 'b', 'tag-b');

      const compound = createCompoundCommand([createDeleteItemCommand('a'), createDeleteItemCommand('b')]);
      await compound.do();

      expect(await listAssignmentsForEntities('boardElement', ['a', 'b'])).toEqual([]);

      await compound.undo();

      expect((await listAssignmentsForEntities('boardElement', ['a'])).map((row) => row.tagId)).toEqual(['tag-a']);
      expect((await listAssignmentsForEntities('boardElement', ['b'])).map((row) => row.tagId)).toEqual(['tag-b']);
   });

   it('an untagged item deletes and restores with no assignment churn', async () => {
      const board = await repository.createBoard('Board');
      await repository.addItem(makeItem('bare', board.id, 0));

      const command = createDeleteItemCommand('bare');
      await command.do();
      await command.undo();

      expect(await repository.getItem('bare')).toBeDefined();
      expect(await listAssignmentsForEntities('boardElement', ['bare'])).toEqual([]);
   });
});
