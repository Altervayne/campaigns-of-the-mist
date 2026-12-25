// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Type Imports --
import type { UndoTarget } from '@/lib/elementWindow/elementWindowUndo';
import type { WorkspaceKind } from '@/lib/workspaceKind/workspaceKind';
import type { Feature } from './feature';

/* The app with a feature registered and without it. Each test loads a fresh copy over the list it gives. */

// The first load transforms the whole app.
vi.setConfig({ testTimeout: 60_000 });

const WORKSPACE_KEY = 'characters-of-the-mist_workspace';
const MAP_TAB = { id: 'm1', type: 'map', title: 'Atlas', zoom: 2 };
const PDF_TAB = { id: 'p1', type: 'pdf', title: 'Rules' };
const MAP_ROW = { id: 'm1', name: 'Atlas', parentMapId: null, order: 0, imageAssetHash: null, dims: null, viewport: null, createdAt: 1, updatedAt: 1 };
const PDF_ROW = { id: 'p1', title: 'Rules', assetHash: 'hash', coverAssetHash: null, pageCount: 4 };
const note = (id: string) => ({ id, type: 'note' });

const store = (openTabs: unknown[], activeId: string | null) => localStorage.setItem(WORKSPACE_KEY, JSON.stringify({ openTabs, activeId }));
const stored = () => JSON.parse(localStorage.getItem(WORKSPACE_KEY)!) as { openTabs: { id: string }[]; activeId: string | null };
const storedIds = () => stored().openTabs.map((tab) => tab.id);

/** Loads the app with the features `list` resolves to. */
async function loadApp(list: () => Promise<{ FEATURES: readonly Feature[] }>) {
   vi.resetModules();
   vi.doUnmock('@features');
   const { FEATURES } = await list();
   vi.doMock('@features', () => ({ FEATURES }));
   const registry = await import('@/lib/workspaceKind/registry');
   const { flushAll } = await import('@/lib/workspaceKind/flushAll');
   const { useCharacterBootStore } = await import('@/lib/character/characterPersistence');
   const { runCharacterBoot, useTabManagerStore } = await import('@/lib/character/tabManagerStore');
   const { openEntityTab } = await import('@/lib/portals/openEntityTab');
   const { drawerDatabase } = await import('@/lib/drawer/drawerDatabase');
   const { importNote } = await import('@/lib/notes/noteRepository');
   const { importPdf } = await import('@/lib/pdf/pdfRepository');
   const deviceType = await import('@/hooks/useDeviceType');
   const manager = () => useTabManagerStore.getState();
   return {
      ...registry, flushAll, runCharacterBoot, openEntityTab, drawerDatabase, importNote, importPdf, useCharacterBootStore, manager,
      onDevice: (type: 'mobile' | 'desktop') => vi.spyOn(deviceType, 'getEffectiveDeviceType').mockReturnValue(type),
      shownIds: () => manager().openTabs.map((tab) => tab.id),
   };
}

const without = () => loadApp(() => import('./core'));

beforeEach(() => {
   const items = new Map<string, string>();
   vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
   });
});

afterEach(() => {
   vi.doUnmock('@features');
   vi.restoreAllMocks();
   vi.unstubAllGlobals();
});

it.each([
   ['full', () => import('./full'), ['character', 'board', 'note', 'pdf', 'map']],
   ['web', () => import('./web'), ['character', 'board', 'note', 'pdf']],
   ['core', () => import('./core'), ['character', 'board', 'note']],
] as const)('lists the kinds of the %s registry in order', async (_name, list, types) => {
   const app = await loadApp(list);
   expect(app.listWorkspaceKinds().map((kind) => kind.type)).toEqual(types);
});

describe('a feature with a kind of its own', () => {
   const undoTarget: UndoTarget = { canUndo: () => true, canRedo: () => false, undo: () => {}, redo: () => {} };
   let activeId: string | null;
   const flush = vi.fn(async () => false);
   const kind: WorkspaceKind & { type: 'map' } = {
      type: 'map', supportedOnMobile: false, mobileWeight: 1, linkTrail: 'afterOpen', contributions: [],
      open: async (_id, show) => show({ title: 'Fake' }),
      findStored: async () => null,
      hydrate: async () => true, load: async () => {}, ensureInstance: () => {}, isLoaded: () => true,
      instanceIds: () => (activeId === null ? [] : [activeId]),
      activate: (id) => { activeId = id; },
      undoTarget: () => (activeId === null ? null : undoTarget),
      readName: () => 'Fake', tabLabel: () => ({ title: 'Fake' }), isDirty: async () => false,
      markSaved: () => {}, flush, dispose: () => {}, close: async () => {}, discard: async () => {},
   };
   const withFake = () => loadApp(async () => ({ FEATURES: [{ kind, loadView: async () => ({ default: () => null }) }] }));

   beforeEach(() => { activeId = null; });

   it('is found, opened, undone and flushed while it is registered', async () => {
      const app = await withFake();
      expect(app.getWorkspaceKind('map')).toBe(kind);
      expect(app.hasWorkspaceKind('map')).toBe(true);
      expect(app.activeUndoTarget()).toBeNull();

      await app.manager().actions.openMapTab('m1');
      expect(app.shownIds()).toEqual(['m1']);
      expect(app.activeUndoTarget()).toBe(undoTarget);
      expect(await app.flushAll()).toEqual([{ id: 'm1', type: 'map', name: 'Fake' }]);
   });

   it('is reached by nothing once it is removed', async () => {
      const app = await without();
      activeId = 'm1';
      flush.mockClear();
      expect(app.getWorkspaceKind('map')).toBeNull();
      expect(app.hasWorkspaceKind('map')).toBe(false);
      expect(app.activeUndoTarget()).toBeNull();
      expect(await app.flushAll()).toEqual([]);
      expect(flush).not.toHaveBeenCalled();
   });
});

describe.each(['desktop', 'mobile'] as const)('the tabs of an absent feature on %s', (device) => {
   async function boot(openTabs: unknown[], activeId: string) {
      store(openTabs, activeId);
      const app = await without();
      app.onDevice(device);
      const { items, maps, notes, pdfDocs } = app.drawerDatabase;
      await Promise.all([items, maps, notes, pdfDocs].map((table) => table.clear()));
      await maps.put(MAP_ROW);
      await app.importPdf(PDF_ROW, null);
      for (const id of ['a', 'b', 'c']) await app.importNote({ id, title: id, body: '' }, null);
      expect(app.useCharacterBootStore.getState().isBootHydrating).toBe(true);
      await app.runCharacterBoot();
      expect(app.useCharacterBootStore.getState().isBootHydrating).toBe(false);
      return app;
   }

   it('stay stored in place, unseen, and boot lands on the first other tab', async () => {
      const app = await boot([MAP_TAB, note('a'), PDF_TAB, note('b')], 'm1');
      expect(app.shownIds()).toEqual(['a', 'b']);
      expect(app.manager().activeTabId).toBe('a');
      expect(storedIds()).toEqual(['m1', 'a', 'p1', 'b']);
      expect(stored().openTabs[0]).toEqual(MAP_TAB);
      expect(stored().openTabs[2]).toEqual(PDF_TAB);
   });

   it('lead to the menu when there is nothing else', async () => {
      const app = await boot([MAP_TAB], 'm1');
      expect(app.manager()).toMatchObject({ openTabs: [], activeTabId: null });
      expect(stored().openTabs).toEqual([MAP_TAB]);
   });

   it('survive the tabs around them closing, with their rows', async () => {
      const app = await boot([note('a'), MAP_TAB, note('b'), PDF_TAB], 'a');
      const { actions } = app.manager();
      const close = async (id: string) => (device === 'mobile' ? actions.mobileCloseTab(id) : actions.closeTab(id));
      await (device === 'mobile' ? actions.mobileOpenNoteTab('c') : actions.openNoteTab('c'));
      expect(storedIds()).toEqual(['a', 'm1', 'b', 'p1', 'c']);
      for (const id of ['a', 'b', 'c']) await close(id);
      expect(stored().openTabs).toEqual([MAP_TAB, PDF_TAB]);
      expect(await app.drawerDatabase.maps.get('m1')).toEqual(MAP_ROW);
      expect(await app.drawerDatabase.pdfDocs.get('p1')).toMatchObject(PDF_ROW);
   });
});

it('opens and creates nothing for an absent feature', async () => {
   const app = await without();
   app.onDevice('desktop');
   await app.drawerDatabase.maps.clear();
   await app.drawerDatabase.maps.put(MAP_ROW);
   const { actions } = app.manager();
   await actions.openMapTab('m1');
   await actions.createMapTab();
   await actions.openPdfTab('p1');
   actions.dropMapTab('m1');
   actions.renameMapTab('m1', 'Renamed');
   expect(app.manager()).toMatchObject({ openTabs: [], activeTabId: null });
   expect(await app.drawerDatabase.maps.toArray()).toEqual([MAP_ROW]);

   const onMissing = vi.fn();
   const onNavigated = vi.fn();
   await app.openEntityTab('map', 'm1', { actions, onMissing, onNavigated });
   await app.openEntityTab('pdf', 'p1', { actions, onMissing, onNavigated });
   expect(onMissing).toHaveBeenCalledTimes(2);
   expect(onNavigated).not.toHaveBeenCalled();
});

describe('the repositories', () => {
   const MAP_CODE = ['@/lib/stores/mapStore', '@/lib/maps/mapRepository', '@/lib/maps/mapRegionRepository', '@/lib/maps/mapPinRepository', '@/lib/maps/getMapBlob', '@/lib/maps/mapTileRepository', '@/lib/maps/mapCascade', '@/lib/maps/mapDrawerItem', '@/lib/workspaceKind/mapKind'];

   beforeEach(() => {
      vi.resetModules();
      for (const path of MAP_CODE) vi.doMock(path, () => { throw new Error(`${path} was loaded`); });
   });
   afterEach(() => { for (const path of MAP_CODE) vi.doUnmock(path); });

   it('load and work without any map code', async () => {
      const { createFolder, createItem, getItem, getMapItemIdMap } = await import('@/lib/drawer/drawerRepository');
      const { importBoard, loadBoard } = await import('@/lib/board/boardRepository');
      const { getCharacter, saveCharacter } = await import('@/lib/character/characterRepository');
      const { getNote, importNote } = await import('@/lib/notes/noteRepository');
      const { getPdf, importPdf } = await import('@/lib/pdf/pdfRepository');
      const { drawerDatabase } = await import('@/lib/drawer/drawerDatabase');
      await drawerDatabase.items.clear();

      const folder = await createFolder({ name: 'Atlas', parentFolderId: null });
      const item = await createItem({ name: 'City', game: 'NEUTRAL', type: 'MAP', content: { rootMapId: 'm1' }, parentFolderId: folder.id });
      expect(await getItem(item.id)).toMatchObject({ type: 'MAP', content: { rootMapId: 'm1' } });
      expect((await getMapItemIdMap()).get('m1')).toBe(item.id);

      await importNote({ id: 'n1', title: 'Rumours', body: '' }, null);
      await importPdf(PDF_ROW, null);
      await importBoard({ id: 'b1', name: 'Docks', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1, items: [] });
      await saveCharacter({ id: 'c1', name: 'Kael', game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] } });
      expect((await getNote('n1'))?.title).toBe('Rumours');
      expect((await getPdf('p1'))?.title).toBe('Rules');
      expect((await loadBoard('b1'))?.name).toBe('Docks');
      expect((await getCharacter('c1'))?.name).toBe('Kael');
   });
});
