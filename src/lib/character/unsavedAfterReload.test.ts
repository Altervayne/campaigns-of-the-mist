// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { addItem, importBoard, loadBoard, saveBoard, getBoard } from '@/lib/board/boardRepository';
import { getNote, importNote, patchNote } from '@/lib/notes/noteRepository';
import { disposeBoardInstance, getBoardInstanceIds, getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { disposeNoteInstance, getNoteInstanceIds, getOrCreateNoteInstance } from '@/lib/notes/noteStoreRegistry';
import * as deviceTypeModule from '@/hooks/useDeviceType';
import { getCharacter, saveCharacter } from './characterRepository';
import { discardPersistenceHandle } from './characterPersistence';
import { disposeInstance, getCharacterInstanceIds, getOrCreateInstance } from './characterStoreRegistry';
import { __resetMobileKeepAliveForTest, __setMobileResidentBudgetForTest, runCharacterBoot, useTabManagerStore } from './tabManagerStore';
import { writeWorkspace } from './workspaceSession';

// -- Type Imports --
import type { Board, Note } from '@/lib/types/board';
import type { Character } from '@/lib/types/character';
import type { DrawerItemContent, GeneralItemType } from '@/lib/types/drawer';
import type { OpenTab, TabType } from './tabManagerStore';

/*
 * The unsaved flag after a reload, and every close that depends on it. A reload is a boot over the stored rows:
 * the in-memory flag is gone, so it has to come back from the content.
 */

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
   id: 'c1', name: 'Hero', game: 'LEGENDS', drawerItemId: 'c-item', cards: [], journals: [], sheetLayout: [],
   trackers: { statuses: [], storyTags: [], storyThemes: [] }, ...overrides,
});
const makeNote = (overrides: Partial<Note> = {}): Note => ({ id: 'n1', title: 'Note', body: 'Body', ...overrides });
const makeBoard = (overrides: Partial<Board> = {}): Board => ({
   id: 'b1', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: 'b-item', nextLayerSeq: 1,
   items: [{ id: 'p1', kind: 'pin', x: 0, y: 0, width: 10, height: 10, z: 5, content: { kind: 'pin', color: '#ffffff' } }], ...overrides,
});

const fileItem = (id: string, type: GeneralItemType, content: DrawerItemContent) =>
   drawerDatabase.items.put({ id, parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'NEUTRAL', type, name: 'Saved', createdAt: 0, updatedAt: 0, content });

const TAB_ID: Record<'character' | 'board' | 'note', string> = { character: 'c1', board: 'b1', note: 'n1' };
const tabFor = (type: 'character' | 'board' | 'note'): OpenTab => ({ id: TAB_ID[type], type: type as TabType });
const actions = () => useTabManagerStore.getState().actions;
const openIds = () => useTabManagerStore.getState().openTabs.map((tab) => tab.id);
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

const flagOf = (type: 'character' | 'board' | 'note'): boolean => {
   if (type === 'board') return getOrCreateBoardInstance('b1').getState().hasUnsavedChanges;
   if (type === 'note') return getOrCreateNoteInstance('n1').getState().hasUnsavedChanges;
   return getOrCreateInstance('c1').getState().hasUnsavedChanges;
};

function disposeAll(): void {
   for (const id of getCharacterInstanceIds()) { discardPersistenceHandle(id); disposeInstance(id); }
   getBoardInstanceIds().forEach(disposeBoardInstance);
   getNoteInstanceIds().forEach(disposeNoteInstance);
}

/** Drops every live instance and boots over the stored rows. */
async function reload(...tabs: OpenTab[]): Promise<void> {
   disposeAll();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   writeWorkspace({ openTabs: tabs, activeId: tabs[0].id });
   await runCharacterBoot();
}

/** Saves one linked copy of each kind, matching its drawer item. */
async function seedSaved(): Promise<void> {
   await fileItem('c-item', 'FULL_CHARACTER_SHEET', makeCharacter());
   await saveCharacter(makeCharacter());
   await fileItem('n-item', 'NOTE', makeNote());
   await importNote(makeNote(), 'n-item');
   await fileItem('b-item', 'FULL_BOARD', makeBoard());
   await importBoard(makeBoard());
}

beforeEach(async () => {
   const store = new Map<string, string>();
   (globalThis as unknown as { localStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }).localStorage = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => void store.set(key, value),
      removeItem: (key) => void store.delete(key),
   };
   await Promise.all([drawerDatabase.characters, drawerDatabase.notes, drawerDatabase.boards, drawerDatabase.boardItems, drawerDatabase.items].map((table) => table.clear()));
   useTabManagerStore.setState({ openTabs: [], activeTabId: null, pendingCloseTabId: null });
   __resetMobileKeepAliveForTest();
   await seedSaved();
});

afterEach(async () => {
   vi.restoreAllMocks();
   disposeAll();
   await tick();
});

describe.each(['character', 'board', 'note'] as const)('a %s after a reload', (type) => {
   const edit = {
      character: () => saveCharacter(makeCharacter({ name: 'Edited' })),
      note: () => patchNote('n1', { body: 'Edited' }),
      board: () => addItem({ ...makeBoard().items[0], id: 'p2', boardId: 'b1' }),
   }[type];
   const unlink = {
      character: () => saveCharacter(makeCharacter({ drawerItemId: undefined })),
      note: () => importNote(makeNote(), null),
      board: () => importBoard(makeBoard({ drawerItemId: null })),
   }[type];

   it('is clean when it matches its drawer item, and closes without asking', async () => {
      await reload(tabFor(type));
      expect(flagOf(type)).toBe(false);

      await actions().requestCloseTab(TAB_ID[type]);
      expect(useTabManagerStore.getState().pendingCloseTabId).toBeNull();
      expect(openIds()).toEqual([]);
   });

   it('is dirty with unsaved edits, and closing asks before the row is deleted', async () => {
      await edit();
      await reload(tabFor(type));
      expect(flagOf(type)).toBe(true);

      actions().closeActiveTab();
      await vi.waitFor(() => expect(useTabManagerStore.getState().pendingCloseTabId).toBe(TAB_ID[type]));
      expect(openIds()).toEqual([TAB_ID[type]]);

      actions().cancelCloseTab();
      expect(useTabManagerStore.getState().pendingCloseTabId).toBeNull();
      expect(openIds()).toEqual([TAB_ID[type]]);
   });

   it('is dirty when it was never saved', async () => {
      await unlink();
      await reload(tabFor(type));
      expect(flagOf(type)).toBe(true);
   });

   it('is dirty when its drawer item is gone', async () => {
      await drawerDatabase.items.clear();
      await reload(tabFor(type));
      expect(flagOf(type)).toBe(true);
   });

   it('asks when its drawer item is deleted while the tab is open', async () => {
      await reload(tabFor(type));
      await drawerDatabase.items.clear();

      await actions().requestCloseTab(TAB_ID[type]);
      expect(useTabManagerStore.getState().pendingCloseTabId).toBe(TAB_ID[type]);
   });
});

describe('copies nobody edited', () => {
   it('keeps a panned board clean, across its stored z repair', async () => {
      await reload(tabFor('board'));
      await vi.waitFor(async () => expect((await loadBoard('b1'))!.items[0].z).toBe(0));
      const record = (await getBoard('b1'))!;
      await saveBoard({ ...record, viewport: { x: 400, y: 20, zoom: 2 } });

      await reload(tabFor('board'));
      expect(flagOf('board')).toBe(false);
   });

   it('keeps an untouched new board and note clean', async () => {
      await actions().createBoardTab();
      await actions().createNoteTab();
      const [board, note] = useTabManagerStore.getState().openTabs;
      await reload(board, note);

      expect(getOrCreateBoardInstance(board.id).getState().hasUnsavedChanges).toBe(false);
      expect(getOrCreateNoteInstance(note.id).getState().hasUnsavedChanges).toBe(false);
   });

   it('opens a character saved by an older version clean, and keeps it clean after a reload', async () => {
      const legacy = { id: 'c1', name: 'Hero', game: 'LEGENDS', version: '1.0.0', cards: [], trackers: { statuses: [], storyTags: [] } } as unknown as Character;
      await fileItem('c-item', 'FULL_CHARACTER_SHEET', legacy);
      actions().openCharacterTab(structuredClone(legacy), 'c-item');
      expect(flagOf('character')).toBe(false);
      await vi.waitFor(async () => expect((await getCharacter('c1'))?.character.version).toBe('1.0.0'), { timeout: 1000 });

      await reload(tabFor('character'));
      expect(flagOf('character')).toBe(false);
   });
});

describe('the phone', () => {
   beforeEach(() => { vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('mobile'); });

   it('restores the active tab with its flag', async () => {
      await saveCharacter(makeCharacter({ drawerItemId: 'never-existed' }));
      await reload(tabFor('character'));
      expect(flagOf('character')).toBe(true);
   });

   it('keeps the flag through eviction and rehydration', async () => {
      __setMobileResidentBudgetForTest(1);
      await reload(tabFor('character'));
      actions().mobileOpenCharacter(makeCharacter({ id: 'c2', name: 'Two' }), 'c2-item');
      getOrCreateInstance('c1').getState().actions.updateCharacterName('Edited');
      actions().mobileOpenCharacter(makeCharacter({ id: 'c3', name: 'Three' }), 'c3-item');
      expect(getCharacterInstanceIds()).not.toContain('c1');
      await tick();

      await actions().mobileSetActiveTab('c1');
      expect(flagOf('character')).toBe(true);
   });

   it('refreshes the flags of background tabs, resident or cold', async () => {
      await patchNote('n1', { body: 'Edited' });
      await reload(tabFor('character'), { ...tabFor('note'), dirty: false });
      getOrCreateInstance('c1').getState().actions.updateCharacterName('Edited');

      await actions().refreshMobileDirtyFlags();
      expect(useTabManagerStore.getState().openTabs.map((tab) => tab.dirty)).toEqual([true, true]);
      expect(getNoteInstanceIds()).not.toContain('n1');
      expect((await getNote('n1'))?.body).toBe('Edited');
   });
});
