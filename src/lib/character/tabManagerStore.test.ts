// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { useTabManagerStore, runCharacterBoot, __resetMobileKeepAliveForTest } from './tabManagerStore';
import {
   SINGLE_ACTIVE_INSTANCE_ID,
   disposeInstance,
   getActiveCharacterStore,
   getCharacterInstanceIds,
   getOrCreateInstance,
} from './characterStoreRegistry';
import { detachPersistenceHandle, useCharacterBootStore } from './characterPersistence';
import { saveCharacter, getCharacter } from './characterRepository';
import { readWorkspace, writeWorkspace, WORKSPACE_KEY } from './workspaceSession';
import { ACTIVE_CHARACTER_ID_KEY } from './characterSession';
import {
   disposeBoardInstance,
   getActiveBoardStore,
   getBoardInstanceIds,
   getOrCreateBoardInstance,
   setActiveBoardInstance,
} from '@/lib/board/boardStoreRegistry';
import { createBoard, getBoard } from '@/lib/board/boardRepository';
import { createRegionWithChild } from '@/lib/maps/mapRegionRepository';
import { createPoi } from '@/lib/maps/mapPinRepository';
import { renameMap } from '@/lib/maps/mapRepository';
import { saveMapTree } from '@/lib/maps/mapDrawerItem';
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { useMapStore } from '@/lib/stores/mapStore';
import * as deviceTypeModule from '@/hooks/useDeviceType';

// -- Type Imports --
import type { Character } from '@/lib/types/character';

/*
 * Tests for the multi-tab TabManager: lifted cap (keep-alive, focus-or-add),
 * workspace persistence + backward seed, and boot restore-of-many. Runs against
 * fake-indexeddb plus an in-memory localStorage shim.
 */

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

function makeCharacter(id: string, overrides: Partial<Character> = {}): Character {
   return {
      id,
      name: 'Hero',
      game: 'LEGENDS',
      cards: [],
      journals: [],
      sheetLayout: [],
      trackers: { statuses: [], storyTags: [], storyThemes: [] },
      ...overrides,
   } as Character;
}

const FIXTURE_IDS = ['A', 'B', 'C', 'D', 'old', 'gone', SINGLE_ACTIVE_INSTANCE_ID];

beforeEach(async () => {
   installLocalStorageShim();
   await drawerDatabase.characters.clear();
   await drawerDatabase.meta.clear();
   await drawerDatabase.boards.clear();
   await drawerDatabase.boardItems.clear();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   __resetMobileKeepAliveForTest();
});

afterEach(async () => {
   vi.restoreAllMocks();
   // Keep-alive can leave several live instances (including re-minted import ids); sweep them all.
   getCharacterInstanceIds().forEach((id) => {
      detachPersistenceHandle(id);
      disposeInstance(id);
   });
   FIXTURE_IDS.forEach((id) => {
      detachPersistenceHandle(id);
      disposeInstance(id);
   });
   getBoardInstanceIds().forEach((id) => disposeBoardInstance(id));
   setActiveBoardInstance(null);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   await new Promise((resolve) => setTimeout(resolve, 0));
});

describe('multi-tab lifecycle (keep-alive)', () => {
   it('opens three live tabs and switches active without disposing', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'));
      actions.openCharacterTab(makeCharacter('B'));
      actions.openCharacterTab(makeCharacter('C'));

      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'B', 'C']);
      expect(useTabManagerStore.getState().activeTabId).toBe('C');

      const instA = getOrCreateInstance('A');
      const instC = getOrCreateInstance('C');

      actions.setActiveTab('A');
      expect(useTabManagerStore.getState().activeTabId).toBe('A');
      expect(getActiveCharacterStore()).toBe(instA);
      // Switching disposes nothing: A and C are the same instances as before.
      expect(getOrCreateInstance('C')).toBe(instC);
      expect(getOrCreateInstance('A')).toBe(instA);
   });

   it('closeTab disposes only that tab and activates a neighbour (right, else left, else menu)', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'));
      actions.openCharacterTab(makeCharacter('B'));
      actions.openCharacterTab(makeCharacter('C'));
      actions.setActiveTab('B');

      const instB = getOrCreateInstance('B');
      const instA = getOrCreateInstance('A');

      actions.closeTab('B');
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'C']);
      expect(useTabManagerStore.getState().activeTabId).toBe('C'); // right neighbour
      expect(getOrCreateInstance('B')).not.toBe(instB); // B disposed (re-created here)
      expect(getOrCreateInstance('A')).toBe(instA); // A kept alive
      disposeInstance('B'); // clean up the re-created stub

      actions.closeTab('C'); // active, rightmost -> left neighbour A
      expect(useTabManagerStore.getState().activeTabId).toBe('A');

      actions.closeTab('A'); // last tab -> menu fallback
      expect(useTabManagerStore.getState().openTabs).toEqual([]);
      expect(useTabManagerStore.getState().activeTabId).toBeNull();
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance(SINGLE_ACTIVE_INSTANCE_ID));
   });

   it('closing a background tab leaves the active tab untouched', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'));
      actions.openCharacterTab(makeCharacter('B'));
      actions.setActiveTab('B');
      const instB = getOrCreateInstance('B');

      actions.closeTab('A'); // background

      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['B']);
      expect(useTabManagerStore.getState().activeTabId).toBe('B');
      expect(getOrCreateInstance('B')).toBe(instB);
   });
});

describe('closeTab deletes the working record', () => {
   it('removes the character record from storage when a tab is closed for good', async () => {
      await saveCharacter(makeCharacter('A', { name: 'Alpha' }));
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A', { name: 'Alpha' }), 'drawer-1');

      expect(await getCharacter('A')).not.toBeUndefined();

      actions.closeTab('A');
      // The delete is fire-and-forget; let the microtask settle.
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(await getCharacter('A')).toBeUndefined();
   });
});

describe('unsaved-changes tracking', () => {
   it('starts clean when opened from the drawer and dirty when imported (no link)', () => {
      const actions = useTabManagerStore.getState().actions;

      actions.openCharacterTab(makeCharacter('A'), 'drawer-1'); // from the drawer
      expect(getOrCreateInstance('A').getState().hasUnsavedChanges).toBe(false);

      actions.openCharacterTab(makeCharacter('B')); // import / new (no drawer link)
      expect(getOrCreateInstance('B').getState().hasUnsavedChanges).toBe(true);
   });

   it('marks a clean tab dirty on the first content change', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'), 'drawer-1');
      const instA = getOrCreateInstance('A');
      expect(instA.getState().hasUnsavedChanges).toBe(false);

      instA.getState().actions.updateCharacterName('Renamed');
      expect(instA.getState().hasUnsavedChanges).toBe(true);
   });

   it('marks clean after a save links the tab to a drawer item (beats the re-dirty subscription)', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A')); // imported -> dirty
      const instA = getOrCreateInstance('A');
      instA.getState().actions.updateCharacterName('Edited');
      expect(instA.getState().hasUnsavedChanges).toBe(true);

      // The tab->drawer save pattern: relink, then assert clean. linkToDrawerItem swaps
      // the character reference, so the change subscription re-dirties synchronously;
      // the explicit clean must win.
      instA.getState().actions.linkToDrawerItem('drawer-9');
      instA.getState().actions.setHasUnsavedChanges(false);
      expect(instA.getState().hasUnsavedChanges).toBe(false);
   });
});

describe('focus-or-add', () => {
   it('focuses an already-open character without reloading it (state + undo preserved)', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A', { name: 'Original' }));
      const instA = getOrCreateInstance('A');
      instA.getState().actions.updateCharacterName('Edited');
      const pastBefore = instA.temporal.getState().pastStates.length;

      // Re-open the same id with different content -> must focus, not rebuild.
      actions.openCharacterTab(makeCharacter('B'));
      actions.openCharacterTab(makeCharacter('A', { name: 'WOULD-CLOBBER' }));

      expect(getOrCreateInstance('A')).toBe(instA); // same instance
      expect(instA.getState().character?.name).toBe('Edited'); // not reloaded
      expect(instA.temporal.getState().pastStates.length).toBe(pastBefore); // undo intact
      expect(useTabManagerStore.getState().activeTabId).toBe('A'); // focused
   });
});

describe('workspace persistence + backward seed', () => {
   it('persists the workspace on every mutating action', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'));
      actions.openCharacterTab(makeCharacter('B'));

      const persisted = readWorkspace();
      expect(persisted.openTabs.map((t) => t.id)).toEqual(['A', 'B']);
      expect(persisted.activeId).toBe('B');
   });

   it('seeds the workspace from a lone legacy pointer and removes the old key', () => {
      localStorage.setItem(ACTIVE_CHARACTER_ID_KEY, 'old');

      const seeded = readWorkspace();

      expect(seeded).toEqual({ openTabs: [{ id: 'old', type: 'character' }], activeId: 'old' });
      expect(localStorage.getItem(WORKSPACE_KEY)).not.toBeNull();
      expect(localStorage.getItem(ACTIVE_CHARACTER_ID_KEY)).toBeNull();
   });
});

describe('boot restore-of-many', () => {
   it('opens every stored tab in order, prunes a stale one, activates the stored active, and lifts the gate', async () => {
      await saveCharacter(makeCharacter('A', { name: 'Alpha' }));
      await saveCharacter(makeCharacter('B', { name: 'Bravo' }));
      await saveCharacter(makeCharacter('C', { name: 'Charlie' }));
      writeWorkspace({
         openTabs: [
            { id: 'A', type: 'character' },
            { id: 'gone', type: 'character' }, // stale: no record
            { id: 'B', type: 'character' },
            { id: 'C', type: 'character' },
         ],
         activeId: 'B',
      });
      useCharacterBootStore.setState({ isBootHydrating: true });

      await runCharacterBoot();

      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'B', 'C']); // order preserved, 'gone' pruned
      expect(useTabManagerStore.getState().activeTabId).toBe('B');
      expect(getActiveCharacterStore()?.getState().character?.name).toBe('Bravo');
      expect(useCharacterBootStore.getState().isBootHydrating).toBe(false);
      // Pruned workspace persisted.
      expect(readWorkspace().openTabs.map((t) => t.id)).toEqual(['A', 'B', 'C']);
   });

   it('falls back to the menu and lifts the gate when no stored tab survives', async () => {
      writeWorkspace({ openTabs: [{ id: 'gone', type: 'character' }], activeId: 'gone' });
      useCharacterBootStore.setState({ isBootHydrating: true });

      await runCharacterBoot();

      expect(useTabManagerStore.getState().openTabs).toEqual([]);
      expect(useTabManagerStore.getState().activeTabId).toBeNull();
      expect(useCharacterBootStore.getState().isBootHydrating).toBe(false);
   });
});

describe('desktop deactivate (Return to Menu, keep tabs)', () => {
   it('clears the active id and points at the menu fallback while keeping tabs + the live instance', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'));
      actions.openCharacterTab(makeCharacter('B'));
      const instB = getOrCreateInstance('B');

      actions.deactivate();

      expect(useTabManagerStore.getState().activeTabId).toBeNull();
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'B']); // tabs kept
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance(SINGLE_ACTIVE_INSTANCE_ID)); // menu active
      expect(getOrCreateInstance('B')).toBe(instB); // previously-active instance still live
      expect(readWorkspace().activeId).toBeNull(); // persisted

      // Reactivating returns to the same live instance.
      actions.setActiveTab('B');
      expect(getActiveCharacterStore()).toBe(instB);
   });
});

describe('mobile keep-alive lifecycle', () => {
   it('mobileOpenCharacter keeps both characters live across opens (keep-alive), never pruning openTabs', () => {
      const actions = useTabManagerStore.getState().actions;

      actions.mobileOpenCharacter(makeCharacter('A'));
      expect(getCharacterInstanceIds()).toEqual(['A']);

      actions.mobileOpenCharacter(makeCharacter('B'));
      // Keep-alive: A stays live alongside B (within budget); both are in the shared openTabs.
      expect(getCharacterInstanceIds().sort()).toEqual(['A', 'B']);
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'B']);
      expect(useTabManagerStore.getState().activeTabId).toBe('B');
   });

   it('mobileCreateCharacterTab opens a NEW resident tab and keeps the previous (keep-alive)', () => {
      const actions = useTabManagerStore.getState().actions;

      actions.mobileOpenCharacter(makeCharacter('A'));
      actions.mobileCreateCharacterTab('LEGENDS');
      const created = useTabManagerStore.getState().activeTabId!;

      expect(created).not.toBe('A');
      const ids = useTabManagerStore.getState().openTabs.map((t) => t.id);
      expect(ids).toContain('A'); // previous tab kept
      expect(ids).toContain(created);
      expect(getCharacterInstanceIds().sort()).toEqual(['A', created].sort());
   });

   it('mobileImportCharacterTab opens the import as a NEW resident tab under a fresh id, keeping the previous', () => {
      const actions = useTabManagerStore.getState().actions;

      actions.mobileOpenCharacter(makeCharacter('A'));
      actions.mobileImportCharacterTab(makeCharacter('B'));

      // A is kept; the import rides in on a FRESH id (an import is a new entity, never the file's id).
      const liveIds = getCharacterInstanceIds();
      expect(liveIds).toContain('A');
      const newId = liveIds.find((id) => id !== 'A')!;
      expect(newId).not.toBe('B'); // the file's id is re-minted
      expect(useTabManagerStore.getState().activeTabId).toBe(newId);
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', newId]);
   });

   it('mobileReturnToMenu is a keep-alive no-op: active tab and live instances stay put', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.mobileOpenCharacter(makeCharacter('A'));
      actions.mobileOpenCharacter(makeCharacter('B'));

      actions.mobileReturnToMenu();

      expect(getCharacterInstanceIds().sort()).toEqual(['A', 'B']); // instances stay live
      expect(useTabManagerStore.getState().activeTabId).toBe('B'); // active unchanged (the page shows the menu)
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'B']); // kept
   });

   it('mobileCloseSheet destructively closes the active tab, dropping its working row and showing the menu', async () => {
      const actions = useTabManagerStore.getState().actions;
      await saveCharacter(makeCharacter('A'));
      actions.mobileOpenCharacter(makeCharacter('A'));
      expect(await getCharacter('A')).toBeDefined();

      actions.mobileCloseSheet(); // sole tab -> lands on the menu

      expect(getCharacterInstanceIds()).toEqual([]); // no live instance
      expect(useTabManagerStore.getState().activeTabId).toBeNull();
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance(SINGLE_ACTIVE_INSTANCE_ID));
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual([]);
      // The closed record is deleted (async delete settles on the next tick).
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(await getCharacter('A')).toBeUndefined();
   });
});

describe('platform-aware boot', () => {
   it('mobile boot hydrates only the active tab and keeps the full openTabs list', async () => {
      vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('mobile');
      await saveCharacter(makeCharacter('A', { name: 'Alpha' }));
      await saveCharacter(makeCharacter('B', { name: 'Bravo' }));
      await saveCharacter(makeCharacter('C', { name: 'Charlie' }));
      writeWorkspace({
         openTabs: [
            { id: 'A', type: 'character' },
            { id: 'B', type: 'character' },
            { id: 'C', type: 'character' },
         ],
         activeId: 'B',
      });
      useCharacterBootStore.setState({ isBootHydrating: true });

      await runCharacterBoot();

      // The whole list is preserved, but only the active instance is live.
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'B', 'C']);
      expect(useTabManagerStore.getState().activeTabId).toBe('B');
      expect(getCharacterInstanceIds()).toEqual(['B']);
      expect(useCharacterBootStore.getState().isBootHydrating).toBe(false);
   });

   it('desktop boot hydrates all stored tabs', async () => {
      vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('desktop');
      await saveCharacter(makeCharacter('A'));
      await saveCharacter(makeCharacter('B'));
      await saveCharacter(makeCharacter('C'));
      writeWorkspace({
         openTabs: [
            { id: 'A', type: 'character' },
            { id: 'B', type: 'character' },
            { id: 'C', type: 'character' },
         ],
         activeId: 'A',
      });
      useCharacterBootStore.setState({ isBootHydrating: true });

      await runCharacterBoot();

      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'B', 'C']);
      expect(getCharacterInstanceIds().sort()).toEqual(['A', 'B', 'C']);
      expect(useTabManagerStore.getState().activeTabId).toBe('A');
   });

   it('desktop boot preserves a deactivated workspace (null active) as menu + all tabs hydrated', async () => {
      vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('desktop');
      await saveCharacter(makeCharacter('A'));
      await saveCharacter(makeCharacter('B'));
      // activeId null = the user hit "Return to Menu" (deactivated) before reloading.
      writeWorkspace({
         openTabs: [
            { id: 'A', type: 'character' },
            { id: 'B', type: 'character' },
         ],
         activeId: null,
      });
      useCharacterBootStore.setState({ isBootHydrating: true });

      await runCharacterBoot();

      expect(useTabManagerStore.getState().activeTabId).toBeNull(); // stayed at the menu
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'B']); // tabs kept
      expect(getCharacterInstanceIds().sort()).toEqual(['A', 'B']); // all live (desktop keep-alive)
   });
});

describe('reorderTabs', () => {
   it('reorders openTabs and persists the new order, leaving the active tab unchanged', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'));
      actions.openCharacterTab(makeCharacter('B'));
      actions.openCharacterTab(makeCharacter('C'));
      actions.setActiveTab('A');

      actions.reorderTabs('A', 'C'); // move A to C's slot -> [B, C, A]

      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['B', 'C', 'A']);
      expect(useTabManagerStore.getState().activeTabId).toBe('A'); // unchanged by a reorder
      expect(readWorkspace().openTabs.map((t) => t.id)).toEqual(['B', 'C', 'A']); // persisted
   });

   it('is a no-op when the ids match', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'));
      actions.openCharacterTab(makeCharacter('B'));

      actions.reorderTabs('A', 'A');

      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', 'B']);
   });
});

describe('board tabs (plumbing, no UI)', () => {
   it('createBoardTab registers + activates a board instance and sets BOTH pointers', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createBoardTab();

      const boardId = useTabManagerStore.getState().activeTabId!;
      const tab = useTabManagerStore.getState().openTabs.find((t) => t.id === boardId)!;
      expect(tab.type).toBe('board');

      // Board pointer at the new board; character pointer parked on the menu fallback.
      expect(getActiveBoardStore()).toBe(getOrCreateBoardInstance(boardId));
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance(SINGLE_ACTIVE_INSTANCE_ID));
      expect(getActiveCharacterStore()?.getState().character).toBeNull(); // no sheet under a board tab

      // The board record was created and the instance hydrated.
      expect(await getBoard(boardId)).toBeDefined();
      expect(getOrCreateBoardInstance(boardId).getState().boardId).toBe(boardId);
   });

   it('switching between a character and a board tab coordinates both pointers each way', async () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'));
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance('A'));
      expect(getActiveBoardStore()).toBeNull(); // a character tab clears the board pointer

      await actions.createBoardTab();
      const boardId = useTabManagerStore.getState().activeTabId!;
      expect(getActiveBoardStore()).toBe(getOrCreateBoardInstance(boardId));
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance(SINGLE_ACTIVE_INSTANCE_ID)); // menu fallback

      actions.setActiveTab('A'); // back to the character
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance('A'));
      expect(getActiveBoardStore()).toBeNull();

      actions.setActiveTab(boardId); // back to the board
      expect(getActiveBoardStore()).toBe(getOrCreateBoardInstance(boardId));
      expect(getActiveCharacterStore()?.getState().character).toBeNull();
   });

   it('closeTab on a board disposes its instance, deletes its record, and activates the neighbour', async () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A'));
      await actions.createBoardTab(); // openTabs = [A, board]; board active & rightmost
      const boardId = useTabManagerStore.getState().activeTabId!;
      const boardInstance = getOrCreateBoardInstance(boardId);
      expect(await getBoard(boardId)).toBeDefined();

      actions.closeTab(boardId);
      await new Promise((resolve) => setTimeout(resolve, 0)); // settle the fire-and-forget delete

      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A']);
      expect(useTabManagerStore.getState().activeTabId).toBe('A'); // left neighbour (a character)
      expect(getOrCreateBoardInstance(boardId)).not.toBe(boardInstance); // disposed (re-created here)
      expect(await getBoard(boardId)).toBeUndefined(); // record deleted "for good"
      expect(getActiveBoardStore()).toBeNull(); // back on a character -> board pointer cleared
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance('A'));
      disposeBoardInstance(boardId); // clean up the re-created stub
   });

   it('closing the only board tab lands on the menu with both pointers cleared', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createBoardTab();
      const boardId = useTabManagerStore.getState().activeTabId!;

      actions.closeTab(boardId);
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(useTabManagerStore.getState().openTabs).toEqual([]);
      expect(useTabManagerStore.getState().activeTabId).toBeNull();
      expect(getActiveBoardStore()).toBeNull();
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance(SINGLE_ACTIVE_INSTANCE_ID));
   });

   it('desktop boot restores board tabs and prunes a stale one', async () => {
      vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('desktop');
      await saveCharacter(makeCharacter('A'));
      const board = await createBoard('Board One');
      writeWorkspace({
         openTabs: [
            { id: 'A', type: 'character' },
            { id: board.id, type: 'board' },
            { id: 'ghost-board', type: 'board' }, // stale: no record
         ],
         activeId: board.id,
      });
      useCharacterBootStore.setState({ isBootHydrating: true });

      await runCharacterBoot();

      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', board.id]); // ghost pruned
      expect(useTabManagerStore.getState().activeTabId).toBe(board.id);
      // Intended-active board: hydrated + board pointer set, character parked on the fallback.
      expect(getOrCreateBoardInstance(board.id).getState().boardId).toBe(board.id);
      expect(getActiveBoardStore()).toBe(getOrCreateBoardInstance(board.id));
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance(SINGLE_ACTIVE_INSTANCE_ID));
      expect(getCharacterInstanceIds()).toContain('A'); // background character still hydrated (keep-alive)
   });

   it('mobile boot skips board tabs and lands on the menu when the intended-active is a board', async () => {
      vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('mobile');
      await saveCharacter(makeCharacter('A'));
      const board = await createBoard('Board One');
      writeWorkspace({
         openTabs: [
            { id: 'A', type: 'character' },
            { id: board.id, type: 'board' },
         ],
         activeId: board.id, // a board is intended active
      });
      useCharacterBootStore.setState({ isBootHydrating: true });

      await runCharacterBoot();

      // The full list is preserved (the board id stays dormant), but no board is hydrated or active.
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).toEqual(['A', board.id]);
      expect(useTabManagerStore.getState().activeTabId).toBeNull(); // mobile cannot show a board -> menu
      expect(getActiveBoardStore()).toBeNull();
      expect(getBoardInstanceIds()).toEqual([]); // no board instance hydrated
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance(SINGLE_ACTIVE_INSTANCE_ID));
   });
});

describe.runIf(hasItemFeature('MAP'))('map tabs (transient until save)', () => {
   // Close's map bookkeeping (discard / park reconcile) runs as fire-and-forget IndexedDB chains; poll a
   // predicate rather than guessing a fixed delay.
   const settleUntil = async (predicate: () => Promise<boolean>): Promise<void> => {
      for (let attempt = 0; attempt < 100; attempt++) {
         if (await predicate()) return;
         await new Promise((resolve) => setTimeout(resolve, 5));
      }
   };

   /** The denormalized title of the open tab `id`. */
   const tabTitle = (id: string): string | undefined =>
      useTabManagerStore.getState().openTabs.find((tab) => tab.id === id)?.title;

   beforeEach(async () => {
      // Map tables aren't in the shared beforeEach sweep; clear them (+ drawer items) so per-test map/item
      // queries never read a prior test's rows.
      await drawerDatabase.maps.clear();
      await drawerDatabase.mapRegions.clear();
      await drawerDatabase.mapPins.clear();
      await drawerDatabase.items.clear();
   });
   afterEach(() => {
      // Release the map singleton so a closed/left-over map never bleeds into the next test.
      useMapStore.getState().actions.point(null);
   });

   it('createMapTab creates a TRANSIENT map: the db.maps row exists but no MAP drawer item is minted', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;

      expect(await drawerDatabase.maps.get(mapId)).toBeDefined();
      expect((await getMapItemIdMap()).get(mapId)).toBeUndefined();
      expect(await drawerDatabase.items.count()).toBe(0);
   });

   it('first Save mints the MAP reference drawer item (transient -> durable, no aggregate serialized)', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;

      await saveMapTree(mapId);

      const itemId = (await getMapItemIdMap()).get(mapId);
      expect(itemId).toBeDefined();
      const item = await drawerDatabase.items.get(itemId!);
      expect(item?.type).toBe('MAP');
      expect(item?.game).toBe('NEUTRAL');
      // A reference, never a copy: the content is exactly the root pointer.
      expect(item?.content).toEqual({ rootMapId: mapId });
   });

   it('closeTab DISCARDS an unsaved empty map (subtree gone, no item ever existed)', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      expect((await getMapItemIdMap()).get(mapId)).toBeUndefined();

      actions.closeTab(mapId);
      // The discard chains several IndexedDB transactions off a fire-and-forget close; poll until it settles.
      await settleUntil(async () => (await drawerDatabase.maps.get(mapId)) === undefined);

      expect(await drawerDatabase.maps.get(mapId)).toBeUndefined();
      expect(await drawerDatabase.items.count()).toBe(0);
   });

   it('closeTab DISCARDS an unsaved NON-EMPTY map subtree (the warn-gate is the UI leaf; the store reap is unconditional)', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      const { region, child } = await createRegionWithChild(mapId, { kind: 'rect' }, { x: 0, y: 0, scaleX: 100, scaleY: 100, rotation: 0 });

      actions.closeTab(mapId);
      await settleUntil(async () => (await drawerDatabase.maps.get(mapId)) === undefined);

      // No drawer item = unsaved: closeTab reaps the whole subtree (the UI already confirmed the discard).
      expect(await drawerDatabase.maps.get(mapId)).toBeUndefined();
      expect(await drawerDatabase.maps.get(child.id)).toBeUndefined();
      expect(await drawerDatabase.mapRegions.get(region.id)).toBeUndefined();
   });

   it('closeTab PARKS a SAVED map: reconciles the item name from the fresh root, subtree survives', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;

      // Save (mint the item) so the map is now durable, then rename the node straight through the repository
      // (bypassing the store's own rename-sync) so only the park reconcile can carry the new name onto the item.
      await saveMapTree(mapId);
      const itemId = (await getMapItemIdMap()).get(mapId)!;
      await renameMap(mapId, 'Parked Atlas');

      actions.closeTab(mapId);
      // The park reconcile is fire-and-forget off close; poll until the item name catches up.
      await settleUntil(async () => (await drawerDatabase.items.get(itemId))?.name === 'Parked Atlas');

      expect(await drawerDatabase.maps.get(mapId)).toBeDefined(); // parked, not discarded
      expect((await drawerDatabase.items.get(itemId))?.name).toBe('Parked Atlas');
   });

   it('a ROOT rename syncs the denormalized MAP item name (once saved)', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      await saveMapTree(mapId); // the sync is a no-op without an item, so save first
      const itemId = (await getMapItemIdMap()).get(mapId)!;
      // Let the store finish loading the node before renaming (rename reads the current node).
      await new Promise((resolve) => setTimeout(resolve, 0));

      await useMapStore.getState().actions.rename('Renamed Realm');
      await new Promise((resolve) => setTimeout(resolve, 0)); // settle the fire-and-forget item sync

      expect((await drawerDatabase.items.get(itemId))?.name).toBe('Renamed Realm');
   });

   it('a ROOT rename mirrors onto the open map tab denormalized title (so an inactive read shows it)', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      // The tab opens with the create-time default; wait for the node to load, then rename.
      await settleUntil(async () => useMapStore.getState().activeMapId === mapId && useMapStore.getState().map !== null);
      expect(tabTitle(mapId)).toBe('New map');

      await useMapStore.getState().actions.rename('Renamed Realm');
      await settleUntil(async () => tabTitle(mapId) === 'Renamed Realm');

      expect(tabTitle(mapId)).toBe('Renamed Realm');
   });

   it('a ROOT rename in place PERSISTS the denorm to the workspace session (no re-focus)', async () => {
      // The live ordering: load sets the denorm baseline (A), then the SAME active root is renamed to B
      // without any re-focus. The tab strip reads the live denorm, but boot reads the workspace session,
      // which is written only on switch - so the rename must persist here or it reverts to A on reload.
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      await settleUntil(async () => useMapStore.getState().activeMapId === mapId && useMapStore.getState().map !== null);
      expect(readWorkspace().openTabs.find((tab) => tab.id === mapId)?.title).toBe('New map');

      await useMapStore.getState().actions.rename('Persisted Realm');
      await settleUntil(async () => tabTitle(mapId) === 'Persisted Realm');

      expect(readWorkspace().openTabs.find((tab) => tab.id === mapId)?.title).toBe('Persisted Realm');
   });

   it('renameMapTab updates the open tab denorm AND persists it, with no re-focus or reload', async () => {
      // The rename site's deterministic path: the breadcrumb calls this directly after a root rename so the
      // denorm updates even when the tab is not active, independent of the live subscription. Both the live
      // openTabs and the workspace session (the boot source) must carry the new name.
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      expect(tabTitle(mapId)).toBe('New map');

      actions.renameMapTab(mapId, 'Deterministic Realm');

      expect(tabTitle(mapId)).toBe('Deterministic Realm');
      expect(readWorkspace().openTabs.find((tab) => tab.id === mapId)?.title).toBe('Deterministic Realm');
   });

   it('renameMapTab is a no-op for an id that backs no open map tab (a submap)', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;

      actions.renameMapTab('some-submap-id', 'Should Not Appear');

      expect(tabTitle(mapId)).toBe('New map'); // the real tab is untouched
      expect(useTabManagerStore.getState().openTabs.some((tab) => tab.id === 'some-submap-id')).toBe(false);
   });

   it('descending into a submap mirrors the CHILD name onto the tab denorm + session; ascending restores the root', async () => {
      // The tab title tracks the DISPLAYED node, so an inactive tab shows where its descent last was. Both
      // the live denorm and the workspace session (the boot source) must follow the descent and the return.
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      await settleUntil(async () => useMapStore.getState().map !== null);
      await useMapStore.getState().actions.rename('Root Atlas');
      await settleUntil(async () => tabTitle(mapId) === 'Root Atlas');

      const { region } = await createRegionWithChild(mapId, { kind: 'rect' }, { x: 0, y: 0, scaleX: 100, scaleY: 100, rotation: 0 });
      useMapStore.getState().actions.enterRegion(region);
      await settleUntil(async () => tabTitle(mapId) === 'New area');

      expect(tabTitle(mapId)).toBe('New area'); // the child's default name
      expect(readWorkspace().openTabs.find((tab) => tab.id === mapId)?.title).toBe('New area');

      // Ascend back to the root: the denorm returns to the root name.
      useMapStore.getState().actions.goUp();
      await settleUntil(async () => tabTitle(mapId) === 'Root Atlas');
      expect(tabTitle(mapId)).toBe('Root Atlas');
   });

   it('renaming the current descended node updates the tab denorm to that name', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      await settleUntil(async () => useMapStore.getState().map !== null);
      await useMapStore.getState().actions.rename('Root Atlas');
      await settleUntil(async () => tabTitle(mapId) === 'Root Atlas');

      // Descend into an owned child, then rename the CURRENT (descended) node: the tab follows it.
      const { region } = await createRegionWithChild(mapId, { kind: 'rect' }, { x: 0, y: 0, scaleX: 100, scaleY: 100, rotation: 0 });
      useMapStore.getState().actions.enterRegion(region);
      await settleUntil(async () => useMapStore.getState().map?.parentMapId != null);

      await useMapStore.getState().actions.rename('Child Region');
      await settleUntil(async () => tabTitle(mapId) === 'Child Region');

      expect(tabTitle(mapId)).toBe('Child Region');
   });

   it('a scale patch that keeps the map name does NOT rewrite the tab denorm (name/id guard holds)', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      await settleUntil(async () => useMapStore.getState().activeMapId === mapId && useMapStore.getState().map !== null);
      await useMapStore.getState().actions.rename('Stable Realm');
      await settleUntil(async () => tabTitle(mapId) === 'Stable Realm');

      // Corrupt the denorm so the name/id guard is the ONLY thing that can keep the subscription from rewriting.
      useTabManagerStore.setState((state) => ({
         openTabs: state.openTabs.map((tab) => (tab.id === mapId ? { ...tab, title: 'Untouched' } : tab)),
      }));

      // A scale patch swaps in a same-id, same-name node: the guard must skip it before the tab.title check.
      await useMapStore.getState().actions.setScale(mapId, null);
      await new Promise((resolve) => setTimeout(resolve, 5));

      expect(tabTitle(mapId)).toBe('Untouched');
   });

   it('a cold map tab keeps its last-known title when another map is renamed', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapA = useTabManagerStore.getState().activeTabId!;
      await settleUntil(async () => useMapStore.getState().map !== null);
      await useMapStore.getState().actions.rename('Alpha');
      await settleUntil(async () => tabTitle(mapA) === 'Alpha');

      // Open a second map: it becomes the resident one, so A goes cold (out of the singleton).
      await actions.createMapTab();
      const mapB = useTabManagerStore.getState().activeTabId!;
      await settleUntil(async () => useMapStore.getState().activeMapId === mapB && useMapStore.getState().map !== null);

      await useMapStore.getState().actions.rename('Beta');
      await settleUntil(async () => tabTitle(mapB) === 'Beta');

      expect(tabTitle(mapB)).toBe('Beta');
      expect(tabTitle(mapA)).toBe('Alpha'); // cold tab untouched by B's rename
   });

   it('dropMapTab removes an open map tab and clears the singleton without reaping rows', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;

      actions.dropMapTab(mapId);

      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).not.toContain(mapId);
      expect(useMapStore.getState().activeMapId).toBeNull();
      // The drop is tab-only: the durable rows are the delete path's job, so they still exist here.
      expect(await drawerDatabase.maps.get(mapId)).toBeDefined();
   });

   it('closeTab PARKS a SAVED map: its whole subtree (map + region + pin) survives close', async () => {
      const actions = useTabManagerStore.getState().actions;
      await actions.createMapTab();
      const mapId = useTabManagerStore.getState().activeTabId!;
      expect(useTabManagerStore.getState().openTabs.find((t) => t.id === mapId)?.type).toBe('map');

      // Seed a region (+ its child node) and a pin, then Save so the map is durable and closing parks it.
      const { region, child } = await createRegionWithChild(
         mapId,
         { kind: 'rect' },
         { x: 0, y: 0, scaleX: 100, scaleY: 100, rotation: 0 },
      );
      const pin = await createPoi({ mapId, x: 10, y: 20, name: 'Tavern' });
      await saveMapTree(mapId);

      actions.closeTab(mapId);
      await new Promise((resolve) => setTimeout(resolve, 0)); // settle any fire-and-forget work

      // The tab is gone but every durable row remains: closing a saved map parks, it does not reap.
      expect(useTabManagerStore.getState().openTabs.map((t) => t.id)).not.toContain(mapId);
      expect(await drawerDatabase.maps.get(mapId)).toBeDefined();
      expect(await drawerDatabase.maps.get(child.id)).toBeDefined();
      expect(await drawerDatabase.mapRegions.get(region.id)).toBeDefined();
      expect(await drawerDatabase.mapPins.get(pin.id)).toBeDefined();
   });
});

describe('cross-tab undo isolation + routing', () => {
   it('undo on the active tab leaves the other tab untouched, and switching routes undo to the active tab', () => {
      const actions = useTabManagerStore.getState().actions;
      actions.openCharacterTab(makeCharacter('A', { name: 'A0' }));
      actions.openCharacterTab(makeCharacter('B', { name: 'B0' })); // B is active
      const instA = getOrCreateInstance('A');
      const instB = getOrCreateInstance('B');

      // Edit B, then undo via the registry-resolved ACTIVE instance (exactly what the
      // Ctrl+Z router does in useCharacterSheetUndoRedo).
      instB.getState().actions.updateCharacterName('B1');
      const aPastBefore = instA.temporal.getState().pastStates.length;
      getActiveCharacterStore()!.temporal.getState().undo();

      expect(instB.getState().character?.name).toBe('B0'); // B reverted
      expect(instA.getState().character?.name).toBe('A0'); // A untouched
      expect(instA.temporal.getState().pastStates.length).toBe(aPastBefore); // A's undo stack untouched

      // Switch to A -> undo now routes to A, not B.
      actions.setActiveTab('A');
      instA.getState().actions.updateCharacterName('A1');
      getActiveCharacterStore()!.temporal.getState().undo();

      expect(instA.getState().character?.name).toBe('A0'); // A reverted
      expect(instB.getState().character?.name).toBe('B0'); // B still unchanged
   });
});
