// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * The tab manager's teardown paths close the element windows of the owner they tear down, and only those,
 * with one toast that names the owner and offers no Reopen. `closeTab` covers every caller that skips the
 * tab's own close flow (the palette); `rekeyEntityTab` covers Save As. Runs against fake-indexeddb plus an
 * in-memory localStorage shim.
 */

const mocks = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock('@/lib/elementWindow/elementWindowToasts', () => ({
   notifyOwnerWindowsClosed: mocks.notify,
   notifyWindowCapClosed: vi.fn(),
}));

import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { useTabManagerStore } from './tabManagerStore';
import { disposeInstance, getCharacterInstanceIds, peekInstance } from './characterStoreRegistry';
import { detachPersistenceHandle } from './characterPersistence';
import { getCharacter, saveCharacter } from './characterRepository';
import { disposeBoardInstance, getBoardInstanceIds, setActiveBoardInstance } from '@/lib/board/boardStoreRegistry';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Type Imports --
import type { Character } from '@/lib/types/character';
import type { ElementAddress } from '@/lib/elementWindow/elementAddress';

function installLocalStorageShim(): void {
   const store = new Map<string, string>();
   (globalThis as unknown as { localStorage: Storage }).localStorage = {
      get length() {
         return store.size;
      },
      clear: () => store.clear(),
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      removeItem: (key: string) => void store.delete(key),
      setItem: (key: string, value: string) => void store.set(key, String(value)),
   };
}

const character = (id: string, name: string): Character =>
   ({ id, name, game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] } }) as unknown as Character;

const open = (address: ElementAddress) => useElementWindowStore.getState().actions.open(address, { label: 'window' });
const keys = () => useElementWindowStore.getState().windows.map((entry) => entry.key);

beforeEach(async () => {
   installLocalStorageShim();
   mocks.notify.mockReset();
   await drawerDatabase.characters.clear();
   await drawerDatabase.items.clear();
   await drawerDatabase.boards.clear();
   await drawerDatabase.boardItems.clear();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null, pendingCloseTabId: null });
   useElementWindowStore.setState({ windows: [], activeKey: null, flashNonces: {}, undoTargets: {} });
});

afterEach(async () => {
   getCharacterInstanceIds().forEach((id) => {
      detachPersistenceHandle(id);
      disposeInstance(id);
   });
   getBoardInstanceIds().forEach((id) => disposeBoardInstance(id));
   setActiveBoardInstance(null);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   await new Promise((resolve) => setTimeout(resolve, 0));
});

describe('closeTab closes the owner element windows', () => {
   it('closes the closed character windows only and names it in one toast without Reopen', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(character('A', 'Kael'), 'drawer-a');
      actions.openCharacterTab(character('B', 'Mira'), 'drawer-b');
      open({ kind: 'drawerItem', itemId: 'd1' });
      open({ kind: 'characterCard', characterId: 'A', cardId: 'c1' });
      open({ kind: 'characterJournal', characterId: 'B', journalId: 'j1' });
      open({ kind: 'characterTracker', characterId: 'A', slot: 'statuses', trackerId: 't1' });

      actions.closeTab('A');

      expect(keys()).toEqual(['drawerItem:d1', 'characterJournal:B:j1']);
      expect(mocks.notify.mock.calls).toEqual([[2, { kind: 'sheet', name: 'Kael' }]]);
   });

   it('covers the palette close of the active tab', async () => {
      await drawerDatabase.items.put({
         id: 'drawer-a', parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'LEGENDS', type: 'FULL_CHARACTER_SHEET', name: 'Kael',
         createdAt: 0, updatedAt: 0, content: character('A', 'Kael'),
      });
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(character('A', 'Kael'), 'drawer-a');
      open({ kind: 'characterCard', characterId: 'A', cardId: 'c1' });

      actions.closeActiveTab();
      await vi.waitFor(() => expect(useTabManagerStore.getState().openTabs).toEqual([]));

      expect(keys()).toEqual([]);
      expect(mocks.notify.mock.calls).toEqual([[1, { kind: 'sheet', name: 'Kael' }]]);
   });

   it('raises no toast when the owner has no window', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(character('A', 'Kael'), 'drawer-a');
      open({ kind: 'drawerItem', itemId: 'd1' });

      actions.closeTab('A');

      expect(keys()).toEqual(['drawerItem:d1']);
      expect(mocks.notify).not.toHaveBeenCalled();
   });

   it('closes a board tab windows as a board', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createBoardTab();
      const boardId = useTabManagerStore.getState().activeTabId!;
      open({ kind: 'boardItem', boardId, itemId: 'i1' });

      actions.closeTab(boardId);

      expect(keys()).toEqual([]);
      expect(mocks.notify.mock.calls).toEqual([[1, { kind: 'board', name: 'New Board' }]]);
   });
});

describe('rekeyEntityTab closes the old id windows', () => {
   it('closes them before the old instance is disposed, leaving other owners alone', async () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(character('A', 'Kael'), 'drawer-a');
      actions.openCharacterTab(character('B', 'Mira'), 'drawer-b');
      actions.setActiveTab('A');
      open({ kind: 'characterCard', characterId: 'A', cardId: 'c1' });
      open({ kind: 'characterCard', characterId: 'B', cardId: 'c2' });
      // The toast reads the name from the old instance, so it must still be registered when the windows close.
      mocks.notify.mockImplementation(() => {
         expect(peekInstance('A')).toBeDefined();
      });

      await saveCharacter({ ...character('A2', 'Kael'), drawerItemId: 'drawer-a2' } as Character);
      await actions.rekeyEntityTab('character', 'A', 'A2');

      expect(keys()).toEqual(['characterCard:B:c2']);
      expect(mocks.notify.mock.calls).toEqual([[1, { kind: 'sheet', name: 'Kael' }]]);
      expect(peekInstance('A')).toBeUndefined();
      expect(peekInstance('A2')?.getState().character?.name).toBe('Kael');
      expect(useTabManagerStore.getState().activeTabId).toBe('A2');
      expect(await getCharacter('A')).toBeUndefined();
   });
});
