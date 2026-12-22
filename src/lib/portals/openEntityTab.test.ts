// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { saveCharacter } from '@/lib/character/characterRepository';
import { disposeInstance, getOrCreateInstance } from '@/lib/character/characterStoreRegistry';
import { getNote, importNote } from '@/lib/notes/noteRepository';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { openEntityTab } from './openEntityTab';

// -- Type Imports --
import type { Board } from '@/lib/types/board';
import type { Character } from '@/lib/types/character';
import type { OpenEntityDeps } from './openEntityTab';

/* Following a link to a note, a board, or a character: focus an open tab, reopen a closed item, report a dead one. */

const makeDeps = () => {
   const calls: string[] = [];
   const deps = {
      actions: {
         setActiveTab: vi.fn(() => { calls.push('focus'); }),
         openNoteTab: vi.fn(async () => { calls.push('open'); }),
         openCharacterTab: vi.fn(() => { calls.push('open'); }),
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
   await Promise.all([drawerDatabase.characters, drawerDatabase.notes, drawerDatabase.boards, drawerDatabase.boardItems, drawerDatabase.items].map((table) => table.clear()));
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

describe('a link to a character', () => {
   const character: Character = {
      id: 'c1', name: 'Kael', game: 'LEGENDS', drawerItemId: 'item-1', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] },
   };
   const fileSaved = () =>
      drawerDatabase.items.put({
         id: 'item-1', parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'LEGENDS', type: 'FULL_CHARACTER_SHEET', name: 'Kael', createdAt: 0, updatedAt: 0, content: character,
      });
   /** Follows the link with the instance the tab action would have loaded, and returns its unsaved flag. */
   const followFlag = async () => {
      const instance = getOrCreateInstance('c1');
      instance.getState().actions.loadCharacter(character, 'item-1');
      await openEntityTab('character', 'c1', makeDeps().deps);
      return instance.getState().hasUnsavedChanges;
   };

   afterEach(() => disposeInstance('c1'));

   it('focuses an open tab', async () => {
      await saveCharacter(character);
      useTabManagerStore.setState({ openTabs: [{ id: 'c1', type: 'character' }], activeTabId: null });
      const { calls, deps } = makeDeps();
      await openEntityTab('character', 'c1', deps);
      expect(calls).toEqual(['focus', 'navigated']);
   });

   it('opens its row with its drawer link, then records the jump', async () => {
      await fileSaved();
      await saveCharacter({ ...character, name: 'Edited' });
      const { calls, deps } = makeDeps();
      await openEntityTab('character', 'c1', deps);
      expect(calls).toEqual(['open', 'navigated']);
      expect(deps.actions.openCharacterTab).toHaveBeenCalledWith(expect.objectContaining({ name: 'Edited' }), 'item-1');
   });

   it('raises the unsaved flag only when the row differs from its saved copy', async () => {
      await fileSaved();
      await saveCharacter(character);
      expect(await followFlag()).toBe(false);
      await saveCharacter({ ...character, name: 'Edited' });
      expect(await followFlag()).toBe(true);
   });

   it('opens the drawer copy of a closed character with its link', async () => {
      await fileSaved();
      const { calls, deps } = makeDeps();
      await openEntityTab('character', 'c1', deps);
      expect(calls).toEqual(['open', 'navigated']);
      expect(deps.actions.openCharacterTab).toHaveBeenCalledWith(expect.objectContaining({ name: 'Kael' }), 'item-1');
   });

   it('reports a character that no longer exists', async () => {
      const { calls, deps } = makeDeps();
      await openEntityTab('character', 'gone', deps);
      expect(deps.onMissing).toHaveBeenCalledOnce();
      expect(calls).toEqual([]);
   });
});
