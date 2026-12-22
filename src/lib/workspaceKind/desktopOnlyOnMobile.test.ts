// -- Library Imports --
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { getBoardInstanceIds } from '@/lib/board/boardStoreRegistry';
import { importNote } from '@/lib/notes/noteRepository';
import { disposeNoteInstance, getNoteInstanceIds } from '@/lib/notes/noteStoreRegistry';
import { __resetMobileKeepAliveForTest, runCharacterBoot, useTabManagerStore } from '@/lib/character/tabManagerStore';
import { writeWorkspace } from '@/lib/character/workspaceSession';
import * as deviceTypeModule from '@/hooks/useDeviceType';

// -- Type Imports --
import type { OpenTab } from '@/lib/character/tabManagerStore';

/* A board tab a phone inherits from a wider window: it stays in the list, never loads, and keeps its row. */

const BOARD: OpenTab = { id: 'b1', type: 'board' };
const NOTES: OpenTab[] = [{ id: 'n1', type: 'note' }, { id: 'n2', type: 'note' }];
const manager = () => useTabManagerStore.getState();

beforeEach(async () => {
   const store = new Map<string, string>();
   (globalThis as unknown as { localStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }).localStorage = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => void store.set(key, value),
      removeItem: (key) => void store.delete(key),
   };
   vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('mobile');
   __resetMobileKeepAliveForTest();
   await Promise.all([drawerDatabase.notes, drawerDatabase.boards, drawerDatabase.boardItems, drawerDatabase.items].map((table) => table.clear()));
   await importBoard({ id: 'b1', name: 'Docks', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1, items: [] });
   for (const { id } of NOTES) await importNote({ id, title: id, body: '' }, null);
});

afterEach(() => {
   vi.restoreAllMocks();
   getNoteInstanceIds().forEach(disposeNoteInstance);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});

const boot = async (openTabs: OpenTab[], activeId: string) => {
   writeWorkspace({ openTabs, activeId });
   await runCharacterBoot();
};

it('boots to the menu when a board was active, and keeps its tab', async () => {
   await boot([BOARD, NOTES[0]], 'b1');
   expect(manager().activeTabId).toBeNull();
   expect(manager().openTabs.map((tab) => tab.id)).toEqual(['b1', 'n1']);
   expect(getBoardInstanceIds()).toEqual([]);
});

it('does not switch to a board', async () => {
   await boot([NOTES[0], BOARD], 'n1');
   await manager().actions.mobileSetActiveTab('b1');
   expect(manager().activeTabId).toBe('n1');
   expect(getBoardInstanceIds()).toEqual([]);
});

it('skips a board when it picks the tab to land on', async () => {
   await boot([NOTES[0], BOARD, NOTES[1]], 'n1');
   await manager().actions.mobileCloseTab('n1');
   expect(manager().activeTabId).toBe('n2');
});

it('leaves a board out of the unsaved flags', async () => {
   await boot([NOTES[0], BOARD], 'n1');
   await manager().actions.refreshMobileDirtyFlags();
   expect(manager().openTabs.find((tab) => tab.id === 'b1')).toEqual(BOARD);
});

it('drops a board tab without deleting its row', async () => {
   await boot([NOTES[0], BOARD], 'n1');
   await manager().actions.mobileCloseTab('b1');
   expect(manager().openTabs.map((tab) => tab.id)).toEqual(['n1']);
   expect(await loadBoard('b1')).toBeDefined();
});
