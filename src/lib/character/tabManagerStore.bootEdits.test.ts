// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createRegionWithChild } from '@/lib/maps/mapRegionRepository';
import { putMapNode } from '@/lib/maps/mapRepository';
import { importNote } from '@/lib/notes/noteRepository';
import { disposeNoteInstance, getNoteInstanceIds } from '@/lib/notes/noteStoreRegistry';
import { useMapStore } from '@/lib/stores/mapStore';
import { WORKSPACE_KINDS } from '@/lib/workspaceKind/registry';
import * as deviceTypeModule from '@/hooks/useDeviceType';
import { runCharacterBoot, useTabManagerStore } from './tabManagerStore';
import { WORKSPACE_KEY } from './workspaceSession';

/*
 * A desktop shows the active tab first and loads the others behind it, so the user can already open, close, move
 * and rename tabs. Boot must add its own to that list instead of writing back the one it read.
 */

const UNKNOWN = { id: 'x1', type: 'container' };
const note = (id: string) => ({ id, type: 'note' as const });

const manager = () => useTabManagerStore.getState();
const store = (openTabs: unknown[], activeId: string | null) => localStorage.setItem(WORKSPACE_KEY, JSON.stringify({ openTabs, activeId }));
const stored = () => JSON.parse(localStorage.getItem(WORKSPACE_KEY)!) as { openTabs: { id: string; title?: string }[]; activeId: string | null };
const storedIds = () => stored().openTabs.map((tab) => tab.id);
const shownIds = () => manager().openTabs.map((tab) => tab.id);

/** Boots up to the load of note `id`, runs `edit` with only the active tab shown, then lets boot finish. */
async function editDuringBoot(id: string, edit: () => Promise<void> | void): Promise<void> {
   const { hydrate } = WORKSPACE_KINDS.note;
   let release = () => {};
   const held = new Promise<void>((resolve) => { release = resolve; });
   const reached = new Promise<void>((resolve) => {
      vi.spyOn(WORKSPACE_KINDS.note, 'hydrate').mockImplementation(async (noteId) => {
         if (noteId === id) {
            resolve();
            await held;
         }
         return hydrate(noteId);
      });
   });
   const booted = runCharacterBoot();
   await reached;
   await edit();
   release();
   await booted;
}

beforeEach(async () => {
   const items = new Map<string, string>();
   (globalThis as unknown as { localStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }).localStorage = {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, value),
      removeItem: (key) => void items.delete(key),
   };
   vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('desktop');
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   await Promise.all([drawerDatabase.notes, drawerDatabase.maps, drawerDatabase.mapRegions, drawerDatabase.items].map((table) => table.clear()));
   for (const id of ['a', 'b', 'c', 'new']) await importNote({ id, title: id, body: '' }, null);
});

afterEach(() => {
   vi.restoreAllMocks();
   useMapStore.getState().actions.point(null);
   getNoteInstanceIds().forEach(disposeNoteInstance);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});

describe('a desktop boot', () => {
   it.runIf(hasItemFeature('MAP'))('stores the name of a map left in a submap, once the map has loaded', async () => {
      await putMapNode({ id: 'm', name: 'Atlas', parentMapId: null, order: 0, imageAssetHash: null, dims: null, viewport: null, createdAt: 1, updatedAt: 1 });
      await createRegionWithChild('m', { kind: 'rect' }, { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 });
      store([note('a'), { id: 'm', type: 'map', title: 'Cellar' }], 'm');

      await editDuringBoot('a', () => vi.waitFor(() => expect(useMapStore.getState().map?.name).toBe('Atlas')));

      expect(manager().openTabs.find((tab) => tab.id === 'm')?.title).toBe('Atlas');
      expect(stored().openTabs).toEqual([note('a'), { id: 'm', type: 'map', title: 'Atlas' }]);
   });

   it('keeps a tab opened meanwhile, active', async () => {
      store([note('a'), note('b'), note('c')], 'b');
      await editDuringBoot('a', () => manager().actions.openNoteTab('new'));
      expect(shownIds()).toEqual(['a', 'b', 'c', 'new']);
      expect(storedIds()).toEqual(shownIds());
      expect(manager().activeTabId).toBe('new');
   });

   it('keeps a tab closed meanwhile closed, and lands on another', async () => {
      store([note('a'), note('b'), note('c')], 'b');
      await editDuringBoot('a', () => manager().actions.closeTab('b'));
      expect(shownIds()).toEqual(['a', 'c']);
      expect(stored()).toEqual({ openTabs: [note('a'), note('c')], activeId: 'a' });
   });

   it('does not bring back a stored tab opened by a link and closed', async () => {
      store([note('a'), note('b'), note('c')], 'a');
      await editDuringBoot('c', async () => {
         await manager().actions.openNoteTab('b');
         manager().actions.closeTab('b');
      });
      expect(shownIds()).toEqual(['a', 'c']);
      expect(storedIds()).toEqual(['a', 'c']);
   });

   it('keeps an order changed meanwhile', async () => {
      store([note('a'), note('b'), note('c')], 'b');
      await editDuringBoot('a', async () => {
         await manager().actions.openNoteTab('new');
         manager().actions.reorderTabs('new', 'b');
      });
      expect(shownIds()).toEqual(['a', 'new', 'b', 'c']);
      expect(storedIds()).toEqual(shownIds());
   });

   it('stays on the menu when the user returned to it meanwhile', async () => {
      store([note('a'), note('b')], 'b');
      await editDuringBoot('a', () => manager().actions.deactivate());
      expect(manager().activeTabId).toBeNull();
      expect(shownIds()).toEqual(['a', 'b']);
   });

   it('writes the whole session meanwhile, with a tab of an unknown type in its place', async () => {
      store([note('a'), UNKNOWN, note('b'), note('c')], 'b');
      await editDuringBoot('a', () => {
         manager().actions.setTabZoom('b', 1.5);
         expect(shownIds()).toEqual(['b']);
         expect(storedIds()).toEqual(['a', 'x1', 'b', 'c']);
      });
      expect(stored().openTabs).toEqual([note('a'), UNKNOWN, { ...note('b'), zoom: 1.5 }, note('c')]);
   });

   it('keeps every tab when it is asked for twice and the active one loads slower the second time', async () => {
      store([note('a'), note('b'), note('c')], 'b');
      const { hydrate } = WORKSPACE_KINDS.note;
      let release = () => {};
      const held = new Promise<void>((resolve) => { release = resolve; });
      let loads = 0;
      vi.spyOn(WORKSPACE_KINDS.note, 'hydrate').mockImplementation(async (id) => {
         if (id === 'b' && ++loads === 2) await held;
         return hydrate(id);
      });
      const first = runCharacterBoot();
      const second = runCharacterBoot();
      await first;
      release();
      await second;
      expect(shownIds()).toEqual(['a', 'b', 'c']);
      expect(storedIds()).toEqual(['a', 'b', 'c']);
   });
});
