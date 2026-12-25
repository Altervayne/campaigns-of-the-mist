// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const toasts = vi.hoisted(() => [] as [kind: string, message: unknown][]);
vi.mock('react-hot-toast', () => {
   const record = (kind: string) => (message: unknown) => { toasts.push([kind, message]); };
   return { default: Object.assign(record('plain'), { success: record('success'), error: record('error'), dismiss: () => {} }) };
});

// -- Library Imports --
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../messages/en.json';

// -- Component Imports --
import { SidebarMenu } from './SidebarMenu';
import { ActiveBoardStoreProvider } from '@/lib/board/ActiveBoardStoreProvider';
import { ActiveCharacterStoreProvider } from '@/lib/character/ActiveCharacterStoreProvider';

// -- Local Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { getActiveBoardStore } from '@/lib/board/boardStoreRegistry';
import { discardPersistenceHandle } from '@/lib/character/characterPersistence';
import { getActiveCharacterStore, getMenuFallbackInstance } from '@/lib/character/characterStoreRegistry';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { APP_VERSION } from '@/lib/config';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { snapshotMapSubtree } from '@/lib/maps/mapCascade';
import { getMap, putMapNode } from '@/lib/maps/mapRepository';
import { getNote, importNote } from '@/lib/notes/noteRepository';
import { getActiveNoteStore } from '@/lib/notes/noteStoreRegistry';
import { useMapStore } from '@/lib/stores/mapStore';
import { listWorkspaceKinds } from '@/lib/workspaceKind/registry';
import { useNoteMarkdownIO } from '@/hooks/useNoteMarkdownIO';

// -- Type Imports --
import type { ReactElement } from 'react';
import type { MockInstance } from 'vitest';
import type { ActiveWindow } from '@/lib/character/activeWindow';
import type { Board, Note } from '@/lib/types/board';
import type { Card, Character } from '@/lib/types/character';
import type { FullMap, MapNode } from '@/lib/types/map';
import type { TabType } from '@/lib/workspaceKind/tabTypes';

/*
 * The sidebar's imports and updates end to end, from the button to the stored rows, against the real stores and
 * fake-indexeddb. The operating system's picker is the only stand-in: it takes over whichever file input a button
 * opens and, like a browser, reports no change when the input already holds the chosen file.
 */

const hasMaps = hasItemFeature('MAP');
const LABELS = en.WorkspacePage.SidebarMenu;
const NOTIFY = en.Notifications;
const ENVELOPE = '.cotm,.json,application/json';
const ENVELOPE_OR_MARKDOWN = `${ENVELOPE},.md,.markdown,text/markdown`;

/** What a surface other than its own says of a map file. */
const MAP_REFUSAL = hasMaps ? NOTIFY.general.importFailed : NOTIFY.general.importFailedKeepInDrawer;

// ---- The picker ----

/** Stands in for the browser opening a picker; each call's context is the input it was opened for. */
let openPicker: MockInstance<() => void>;
const held = new WeakMap<HTMLInputElement, File>();

function holdFile(input: HTMLInputElement, file: File): void {
   if (!held.has(input)) {
      Object.defineProperty(input, 'files', { configurable: true, get: () => (held.get(input) ? [held.get(input)] : []) });
      Object.defineProperty(input, 'value', { configurable: true, get: () => held.get(input)?.name ?? '', set: () => { held.delete(input); } });
      input.form?.addEventListener('reset', () => held.delete(input));
   }
   held.set(input, file);
}

function press(label: string): HTMLInputElement {
   openPicker.mockClear();
   fireEvent.click(screen.getByTitle(label));
   expect(openPicker, `${label} opens a picker`).toHaveBeenCalledTimes(1);
   return openPicker.mock.contexts[0] as HTMLInputElement;
}

/** Chooses `file` in the picker `label` opens. */
function choose(label: string, file: File): void {
   const input = press(label);
   if (held.get(input) === file) return;
   holdFile(input, file);
   fireEvent.change(input);
}

function cancel(label: string): void {
   press(label).dispatchEvent(new Event('cancel', { bubbles: true }));
}

/** Waits for the next toast and returns every one raised since the last call. */
async function nextToasts(count = 1): Promise<[string, unknown][]> {
   await waitFor(() => expect(toasts.length).toBeGreaterThanOrEqual(count));
   await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
   return toasts.splice(0);
}

// ---- The documents ----

const envelope = (fileType: string, content: object, extra: object = {}) =>
   new File([JSON.stringify({ fileType, game: 'NEUTRAL', version: APP_VERSION, content, ...extra })], `${fileType}.cotm`);

const character = (overrides: Partial<Character> = {}): Character => ({
   id: 'file-character', name: 'From file', game: 'LEGENDS', version: APP_VERSION, cards: [], journals: [], sheetLayout: [],
   trackers: { statuses: [], storyTags: [], storyThemes: [] }, ...overrides,
});
const board = (overrides: Partial<Board> = {}): Board => ({
   id: 'file-board', name: 'From file', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1,
   items: [{ id: 'file-pin', kind: 'pin', x: 0, y: 0, width: 10, height: 10, z: 0, content: { kind: 'pin', color: '#ffffff' } }], ...overrides,
});
const note = (overrides: Partial<Note> = {}): Note => ({ id: 'file-note', title: 'From file', body: 'File body', ...overrides });
const mapNode = (overrides: Partial<MapNode> = {}): MapNode => ({
   id: 'file-map', name: 'From file', parentMapId: null, order: 5, imageAssetHash: null, dims: null, viewport: null, createdAt: 5, updatedAt: 5, ...overrides,
});
const fullMap = (overrides: Partial<MapNode> = {}): FullMap => ({ rootId: 'file-map', name: 'From file', maps: [mapNode(overrides)], regions: [], pins: [] });
const image = { id: 'cover', assetId: 'a', x: 0, y: 0 } as unknown as Note['cover'];

const FILES = {
   character: () => envelope('FULL_CHARACTER_SHEET', character()),
   board: () => envelope('FULL_BOARD', board()),
   note: () => envelope('NOTE', note()),
   map: () => envelope('FULL_MAP', fullMap()),
   markdown: () => new File(['# Marked\n\nMarkdown body'], 'Marked.md'),
   longMarkdown: () => new File(['# Marked\n\nMarkdown body'], 'MARKED.MARKDOWN'),
   unreadable: () => new File(['not json'], 'broken.cotm'),
   newer: () => envelope('FULL_CHARACTER_SHEET', character(), { version: '99.0.0' }),
   unknown: () => envelope('HOLOGRAM', {}),
};

const actions = () => useTabManagerStore.getState().actions;
const tabs = () => useTabManagerStore.getState().openTabs.map(({ id, type }) => ({ id, type }));
const activeTab = () => tabs().find((tab) => tab.id === useTabManagerStore.getState().activeTabId);
/** The name of the active document, read from its live store. */
const activeName = () => {
   const type = activeTab()?.type;
   if (type === 'character') return getActiveCharacterStore()?.getState().character?.name;
   if (type === 'board') return getActiveBoardStore()?.getState().name;
   if (type === 'note') return getActiveNoteStore()?.getState().note?.title;
   if (type === 'map') return useMapStore.getState().map?.name;
};

/** Opens a document of `type` with a name and an id of its own. */
async function openDocument(type: TabType, id = `open-${type}`): Promise<void> {
   await act(async () => {
      if (type === 'character') actions().openCharacterTab(character({ id, name: id }), `item-${id}`);
      if (type === 'board') {
         await importBoard(board({ id, name: id, items: [], drawerItemId: `item-${id}` }));
         await actions().openBoardTab(id);
      }
      if (type === 'note') {
         await importNote(note({ id, title: id, body: 'Old body', cover: image }), `item-${id}`);
         await actions().openNoteTab(id);
      }
      if (type === 'map') {
         await putMapNode(mapNode({ id, name: id, order: 1, createdAt: 1 }));
         await actions().openMapTab(id);
      }
   });
   if (type === 'map') await waitFor(() => expect(useMapStore.getState()).toMatchObject({ activeMapId: id, status: 'ready' }));
}

// ---- The surface ----

const WINDOWS: Record<TabType, ActiveWindow> = { character: 'PLAY_AREA', board: 'BOARD', note: 'NOTE', pdf: 'PDF', map: 'MAP' };
const noop = () => {};

/** The sidebar as the page mounts it: it stays, and the surface it is told about follows the active tab. */
function Workspace() {
   const type = useTabManagerStore((state) => state.openTabs.find((tab) => tab.id === state.activeTabId)?.type);
   const { importMarkdownFile } = useNoteMarkdownIO();
   return (
      <SidebarMenu
         isEditing={false}
         isDrawerOpen={false}
         isCollapsed={false}
         activeWindow={type ? WINDOWS[type] : 'MAIN_MENU'}
         findInDrawerItemId={null}
         onExportNoteMarkdown={noop}
         onImportNoteMarkdownFile={importMarkdownFile}
         onToggleEditing={noop}
         onToggleDrawer={noop}
         onToggleCollapse={noop}
         onOpenSettings={noop}
         onOpenWhatsNew={noop}
         onOpenHelp={noop}
      />
   );
}

function mount(): void {
   render(<ActiveCharacterStoreProvider><ActiveBoardStoreProvider><Workspace /></ActiveBoardStoreProvider></ActiveCharacterStoreProvider>);
}

const mountOn = async (type: TabType) => {
   await openDocument(type);
   mount();
};

const TABLES = ['characters', 'notes', 'boards', 'boardItems', 'maps', 'mapRegions', 'mapPins', 'items', 'folders'] as const;
const clearTables = () => Promise.all(TABLES.map((table) => drawerDatabase[table].clear()));

beforeAll(async () => {
   await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(async () => {
   localStorage.clear();
   await clearTables();
   getMenuFallbackInstance();
   for (const kind of listWorkspaceKinds()) kind.activate(null);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   toasts.length = 0;
   vi.spyOn(console, 'error').mockImplementation(() => {});
   openPicker = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(async () => {
   cleanup();
   vi.restoreAllMocks();
   for (const kind of listWorkspaceKinds()) {
      for (const id of kind.instanceIds()) {
         if (kind.type === 'character') discardPersistenceHandle(id);
         kind.dispose(id);
      }
      kind.activate(null);
   }
   await clearTables();
});

// ---- What each picker offers ----

describe('what each picker offers', () => {
   it('offers Markdown beside the envelope on the menu', () => {
      mount();
      expect(press(LABELS.importWorkspace).accept).toBe(ENVELOPE_OR_MARKDOWN);
   });

   it.each([
      ['character', LABELS.importCharacter, ENVELOPE],
      ['character', LABELS.updateCharacter, ENVELOPE],
      ['character', LABELS.importComponent, ENVELOPE],
      ['board', LABELS.importBoard, ENVELOPE],
      ['board', LABELS.updateBoard, ENVELOPE],
      ['note', LABELS.importNote, ENVELOPE_OR_MARKDOWN],
      ['note', LABELS.updateNote, ENVELOPE_OR_MARKDOWN],
      ...(hasMaps ? [['map', LABELS.importMap, ENVELOPE], ['map', LABELS.updateMap, ENVELOPE]] as const : []),
   ] as const)('on a %s, %s', async (type, label, accept) => {
      await mountOn(type);
      expect(press(label).accept).toBe(accept);
   });

   it('takes one file at a time', async () => {
      await mountOn('note');
      expect(press(LABELS.importNote).multiple).toBe(false);
   });
});

// ---- Importing as new ----

const IMPORTS = [
   ['character', LABELS.importCharacter, NOTIFY.character.imported, 'From file'],
   ['board', LABELS.importBoard, NOTIFY.board.imported, 'From file'],
   ['note', LABELS.importNote, NOTIFY.note.imported, 'From file'],
   ...(hasMaps ? [['map', LABELS.importMap, NOTIFY.map.fileImported, 'From file']] as const : []),
] as const;

/** Every import button that opens a document, and the menu's. */
const IMPORT_BUTTONS = [...IMPORTS.map(([type, label]) => [type, label] as const), ['menu', LABELS.importWorkspace] as const];
const mountFor = (surface: TabType | 'menu') => (surface === 'menu' ? Promise.resolve(mount()) : mountOn(surface));

describe('importing a document', () => {
   it.each(IMPORTS)('opens a %s from its own surface as a new tab', async (type, label, message, name) => {
      await mountOn(type);
      choose(label, FILES[type]());

      expect(await nextToasts()).toEqual([['success', message]]);
      expect(tabs()).toEqual([{ id: `open-${type}`, type }, { id: expect.any(String), type }]);
      expect(activeTab()!.id).not.toBe(`open-${type}`);
      expect(activeTab()!.id).not.toBe(`file-${type}`);
      await waitFor(() => expect(activeName()).toBe(name));
   });

   it.each(IMPORTS)('opens a %s from the menu, moving the sidebar to its surface', async (type, label, message, name) => {
      mount();
      choose(LABELS.importWorkspace, FILES[type]());

      expect(await nextToasts()).toEqual([['success', message]]);
      expect(tabs()).toEqual([{ id: expect.any(String), type }]);
      expect(activeTab()!.id).not.toBe(`file-${type}`);
      await waitFor(() => expect(activeName()).toBe(name));
      expect(screen.getByTitle(label)).toBeTruthy();
      expect(screen.queryByTitle(LABELS.importWorkspace)).toBeNull();
   });

   it('keeps an imported character and note off the drawer', async () => {
      mount();
      choose(LABELS.importWorkspace, envelope('FULL_CHARACTER_SHEET', character({ drawerItemId: 'elsewhere' })));
      await nextToasts();
      expect(getActiveCharacterStore()!.getState().character!.drawerItemId).toBeUndefined();
      choose(LABELS.importCharacter, FILES.character());
      await nextToasts();
      expect(await drawerDatabase.items.count()).toBe(0);
   });

   it.runIf(hasMaps)('files an imported map in the drawer and leaves an imported board out of it', async () => {
      mount();
      choose(LABELS.importWorkspace, FILES.map());
      await nextToasts();
      expect((await drawerDatabase.items.toArray()).map((item) => item.type)).toEqual(['MAP']);
      act(() => actions().deactivate());
      choose(LABELS.importWorkspace, FILES.board());
      await nextToasts();
      expect(await drawerDatabase.items.count()).toBe(1);
   });

   it.each(['markdown', 'longMarkdown'] as const)('opens a %s file as a note', async (file) => {
      for (const label of [LABELS.importWorkspace, LABELS.importNote]) {
         if (label === LABELS.importWorkspace) mount();
         choose(label, FILES[file]());
         expect(await nextToasts()).toEqual([['success', NOTIFY.note.importedMarkdown]]);
         expect(activeTab()!.type).toBe('note');
         expect(activeName()).toBe('Marked');
      }
      expect(tabs()).toHaveLength(2);
   });

   it.each(IMPORT_BUTTONS)('refuses what it cannot open on the %s surface', async (surface, label) => {
      await mountFor(surface);
      const before = tabs();
      const refused: [File, string][] = [
         [envelope('ROLL_TABLE', { id: 'x' }), NOTIFY.general.importFailed],
         [envelope('CUSTOM_THEME', { id: 'x' }), NOTIFY.general.importFailed],
         [FILES.unreadable(), NOTIFY.general.importFailed],
         [FILES.newer(), NOTIFY.general.importFailedKeepInDrawer],
         [FILES.unknown(), NOTIFY.general.importFailedKeepInDrawer],
      ];
      // The menu opens every kind of document; the others open their own.
      if (surface !== 'menu') {
         for (const type of ['character', 'board', 'note'] as const) if (type !== surface) refused.push([FILES[type](), NOTIFY.general.importFailed]);
         if (surface !== 'map') refused.push([FILES.map(), MAP_REFUSAL]);
         if (surface !== 'note') refused.push([FILES.markdown(), NOTIFY.general.importFailed]);
      }
      for (const [file, message] of refused) {
         choose(label, file);
         expect(await nextToasts(), file.name).toEqual([['error', message]]);
      }
      expect(tabs()).toEqual(before);
   });

   it.runIf(!hasMaps)('refuses a map from the menu, pointing to the Drawer', async () => {
      mount();
      choose(LABELS.importWorkspace, FILES.map());
      expect(await nextToasts()).toEqual([['error', MAP_REFUSAL]]);
      expect(tabs()).toEqual([]);
   });

   it.runIf(hasMaps)('refuses a map file with no root', async () => {
      await mountOn('map');
      choose(LABELS.importMap, envelope('FULL_MAP', { ...fullMap(), maps: [] }));
      expect(await nextToasts()).toEqual([['error', NOTIFY.general.importFailed]]);
      expect(tabs()).toHaveLength(1);
   });
});

// ---- Importing a component ----

const tag = { id: 'm', name: 'Main', isActive: false, isScratched: false };
const THEME = { themebook: 'Book', themeType: 'Origin', mainTag: tag, powerTags: [], weaknessTags: [], improvements: [] };
const DETAILS: Record<string, object> = {
   CHARACTER_CARD: { characterName: 'Hero', fellowshipRelationships: [], quintessences: [], backpack: [] },
   CHALLENGE_CARD: { flavor: '', types: [], limits: [], statuses: [], tags: [], mightyTags: [], specials: [], abilities: [] },
};
const card = (cardType: string) => ({ id: 'c', cardType, title: 'Card', details: { game: 'LEGENDS', ...(DETAILS[cardType] ?? THEME) }, isFlipped: false }) as unknown as Card;
const tracker = (trackerType: string) => ({ id: 't', trackerType, name: 'Tracker', tiers: [], mainTag: tag, powerTags: [], weaknessTags: [] });
const sheet = () => getActiveCharacterStore()!.getState().character!;
const componentCount = () => sheet().cards.length + Object.values(sheet().trackers).flat().length;

describe('importing a component', () => {
   it.each([
      ['CHARACTER_THEME', card('CHARACTER_THEME'), true],
      ['GROUP_THEME', card('GROUP_THEME'), true],
      ['IMAGE_CARD', card('IMAGE_CARD'), true],
      ['STATUS_TRACKER', tracker('STATUS'), true],
      ['STORY_TAG_TRACKER', tracker('STORY_TAG'), true],
      ['LOADOUT_THEME', card('LOADOUT_THEME'), false],
      ['CHALLENGE_CARD', card('CHALLENGE_CARD'), true],
      ['STORY_THEME_TRACKER', tracker('STORY_THEME'), true],
      ['POST_IT', { id: 'p' }, false],
      ['FULL_CHARACTER_SHEET', character(), false],
      ['FULL_BOARD', board(), false],
   ] as const)('%s', async (fileType, content, accepted) => {
      await mountOn('character');
      choose(LABELS.importComponent, envelope(fileType, content));

      expect(await nextToasts()).toEqual([accepted ? ['success', NOTIFY.character.componentImported] : ['error', NOTIFY.general.importFailed]]);
      expect(componentCount()).toBe(accepted ? 1 : 0);
      expect(tabs()).toEqual([{ id: 'open-character', type: 'character' }]);
   });

   it('replaces the character card with an imported one', async () => {
      await mountOn('character');
      act(() => getActiveCharacterStore()!.setState({ character: { ...sheet(), cards: [card('CHARACTER_CARD')], sheetLayout: [{ kind: 'card', id: 'c' }] } }));
      choose(LABELS.importComponent, envelope('CHARACTER_CARD', { ...card('CHARACTER_CARD'), title: 'Imported' }));
      expect(await nextToasts()).toEqual([['success', NOTIFY.character.componentImported]]);
      expect(sheet().cards.map((entry) => entry.title)).toEqual(['Imported']);
   });

   it('refuses a card of another game', async () => {
      await mountOn('character');
      const cityTheme = { ...card('CHARACTER_THEME'), details: { ...THEME, game: 'CITY_OF_MIST' } };
      choose(LABELS.importComponent, envelope('CHARACTER_THEME', cityTheme, { game: 'CITY_OF_MIST' }));
      expect(await nextToasts()).toEqual([['error', NOTIFY.general.importFailedWrongGame]]);
      expect(componentCount()).toBe(0);
   });

   it('refuses a second portrait', async () => {
      await mountOn('character');
      choose(LABELS.importComponent, envelope('IMAGE_CARD', card('IMAGE_CARD')));
      await nextToasts();
      choose(LABELS.importComponent, envelope('IMAGE_CARD', card('IMAGE_CARD')));
      expect(await nextToasts()).toEqual([['error', NOTIFY.character.duplicatePortrait]]);
      expect(componentCount()).toBe(1);
   });

   it('refuses a file it cannot read', async () => {
      await mountOn('character');
      for (const [file, message] of [
         [FILES.unreadable(), NOTIFY.general.importFailed],
         [FILES.newer(), NOTIFY.general.importFailedKeepInDrawer],
         [FILES.unknown(), NOTIFY.general.importFailedKeepInDrawer],
      ] as const) {
         choose(LABELS.importComponent, file);
         expect(await nextToasts()).toEqual([['error', message]]);
      }
   });

   it('adds to the sheet that was active when the file was chosen', async () => {
      await openDocument('character', 'other-character');
      await mountOn('character');
      choose(LABELS.importComponent, envelope('GROUP_THEME', card('GROUP_THEME')));
      act(() => actions().setActiveTab('other-character'));
      await nextToasts();
      expect(componentCount()).toBe(0);
      act(() => actions().setActiveTab('open-character'));
      expect(componentCount()).toBe(1);
   });
});

// ---- Updating the open document ----

const DIALOGS = {
   character: [LABELS.updateCharacterConfirmTitle, LABELS.updateCharacterConfirmDescription],
   board: [LABELS.updateBoardConfirmTitle, LABELS.updateBoardConfirmDescription],
   note: [LABELS.updateNoteConfirmTitle, LABELS.updateNoteConfirmDescription],
   map: [LABELS.updateMapConfirmTitle, LABELS.updateMapConfirmDescription],
};
const UPDATES = [
   ['character', LABELS.updateCharacter, NOTIFY.character.updated],
   ['board', LABELS.updateBoard, NOTIFY.board.updated],
   ['note', LABELS.updateNote, NOTIFY.note.updated],
] as const;
const ALL_UPDATES = [...UPDATES, ...(hasMaps ? [['map', LABELS.updateMap, NOTIFY.map.updatedFromFile]] as const : [])] as const;

const dialogText = async () => (await screen.findByRole('alertdialog')).textContent;
const confirm = () => fireEvent.click(screen.getByText(LABELS.updateConfirmButton));

/** Undoes the update from inside its toast. */
function undoFrom(message: unknown): void {
   const { container } = render((message as (instance: { id: string }) => ReactElement)({ id: 'toast' }));
   fireEvent.click(container.querySelector('button')!);
}

describe('updating the open document from a file', () => {
   it.each(ALL_UPDATES)('asks before replacing a %s, and does nothing when cancelled', async (type, label) => {
      await mountOn(type);
      choose(label, FILES[type]());

      expect(await dialogText()).toBe(`${DIALOGS[type].join('')}${en.Common.cancel}${LABELS.updateConfirmButton}`);
      expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
      fireEvent.click(screen.getByText(en.Common.cancel));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(activeName()).toBe(`open-${type}`);
      expect(toasts).toEqual([]);
   });

   it.each(UPDATES)('keeps the id and drawer link of a %s and marks it unsaved', async (type, label, message) => {
      await mountOn(type);
      choose(label, FILES[type]());
      await dialogText();
      confirm();

      expect(await nextToasts()).toEqual([['success', message]]);
      expect(tabs()).toEqual([{ id: `open-${type}`, type }]);
      expect(activeName()).toBe('From file');
      const store = { character: getActiveCharacterStore, board: getActiveBoardStore, note: getActiveNoteStore }[type]()!.getState();
      expect(store.hasUnsavedChanges).toBe(true);
      expect('character' in store ? store.character!.drawerItemId : store.drawerItemId).toBe(`item-open-${type}`);
      if ('character' in store) expect(store.character!.id).toBe('open-character');
      expect(screen.queryByRole('alertdialog')).toBeNull();
   });

   it('stores an updated board and note', async () => {
      await mountOn('board');
      choose(LABELS.updateBoard, FILES.board());
      await dialogText();
      confirm();
      await nextToasts();
      expect(await loadBoard('open-board')).toMatchObject({ name: 'From file', drawerItemId: 'item-open-board', items: [{ id: 'file-pin' }] });

      await openDocument('note');
      choose(LABELS.updateNote, FILES.note());
      await dialogText();
      confirm();
      await nextToasts();
      await waitFor(async () => expect(await getNote('open-note')).toMatchObject({ title: 'From file', body: 'File body', drawerItemId: 'item-open-note' }));
   });

   it('replaces the cover of a note from an envelope and keeps it from Markdown', async () => {
      const cover = () => getActiveNoteStore()!.getState().note!.cover;
      await mountOn('note');
      choose(LABELS.updateNote, FILES.markdown());
      expect(await dialogText()).toBe(`${DIALOGS.note.join('')}${en.Common.cancel}${LABELS.updateConfirmButton}`);
      confirm();
      expect(await nextToasts()).toEqual([['success', NOTIFY.note.updated]]);
      expect(activeName()).toBe('Marked');
      expect(cover()).toEqual(image);

      choose(LABELS.updateNote, FILES.note());
      await dialogText();
      confirm();
      await nextToasts();
      expect(cover()).toBeUndefined();
   });

   it.runIf(hasMaps)('replaces a map tree under its own root and undoes it from the toast', async () => {
      await mountOn('map');
      choose(LABELS.updateMap, FILES.map());
      await dialogText();
      confirm();

      const [[kind, message], ...rest] = await nextToasts();
      expect([kind, rest]).toEqual(['plain', []]);
      expect(await getMap('open-map')).toMatchObject({ name: 'From file', order: 1, createdAt: 1, parentMapId: null });
      expect((await snapshotMapSubtree('open-map'))!.maps).toHaveLength(1);
      await waitFor(() => expect(activeName()).toBe('From file'));

      undoFrom(message);
      await waitFor(async () => expect((await getMap('open-map'))!.name).toBe('open-map'));
      await waitFor(() => expect(activeName()).toBe('open-map'));
   });

   it.runIf(hasMaps)('keeps the map when its file has no root', async () => {
      await mountOn('map');
      choose(LABELS.updateMap, envelope('FULL_MAP', { ...fullMap(), maps: [] }));
      await dialogText();
      confirm();
      expect(await nextToasts()).toEqual([['error', NOTIFY.general.importFailed]]);
      expect((await getMap('open-map'))!.name).toBe('open-map');
   });

   it.each(ALL_UPDATES)('refuses any file but a %s', async (type, label) => {
      await mountOn(type);
      const refused: [File, string][] = [
         [envelope('ROLL_TABLE', { id: 'x' }), NOTIFY.general.importFailed],
         [FILES.unreadable(), NOTIFY.general.importFailed],
         [FILES.newer(), NOTIFY.general.importFailedKeepInDrawer],
         [FILES.unknown(), NOTIFY.general.importFailedKeepInDrawer],
      ];
      for (const [other] of UPDATES) if (other !== type) refused.push([FILES[other](), NOTIFY.general.importFailed]);
      if (type !== 'map') refused.push([FILES.map(), MAP_REFUSAL]);
      if (type !== 'note') refused.push([FILES.markdown(), NOTIFY.general.importFailed]);
      for (const [file, message] of refused) {
         choose(label, file);
         expect(await nextToasts(), file.name).toEqual([['error', message]]);
      }
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(activeName()).toBe(`open-${type}`);
   });

   it.each(ALL_UPDATES)('refuses a %s file once its document is gone', async (type, label) => {
      await mountOn(type);
      const input = press(label);
      act(() => actions().deactivate());
      holdFile(input, FILES[type]());
      fireEvent.change(input);
      expect(await nextToasts()).toEqual([['error', NOTIFY.general.importFailed]]);
      expect(screen.queryByRole('alertdialog')).toBeNull();
   });

   it.each(ALL_UPDATES)('drops a %s update when the document is gone at the confirm', async (type, label) => {
      await mountOn(type);
      choose(label, FILES[type]());
      await dialogText();
      act(() => actions().deactivate());
      confirm();
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
      expect(toasts).toEqual([]);
      act(() => actions().setActiveTab(`open-${type}`));
      await waitFor(() => expect(activeName()).toBe(`open-${type}`));
   });

   it.each(ALL_UPDATES)('replaces the %s active at the confirm, not at the pick', async (type, label) => {
      const other = `other-${type}`;
      await openDocument(type, other);
      await mountOn(type);
      choose(label, FILES[type]());
      await dialogText();
      act(() => actions().setActiveTab(other));
      confirm();
      await nextToasts();
      await waitFor(() => expect(activeName()).toBe('From file'));
      expect(activeTab()!.id).toBe(other);
      act(() => actions().setActiveTab(`open-${type}`));
      await waitFor(() => expect(activeName()).toBe(`open-${type}`));
   });
});

// ---- The picker itself ----

describe('picking again', () => {
   it('opens the same file twice in a row', async () => {
      mount();
      const file = FILES.character();
      choose(LABELS.importWorkspace, file);
      await nextToasts();
      choose(LABELS.importCharacter, file);
      await nextToasts();
      choose(LABELS.importCharacter, file);
      await nextToasts();
      expect(tabs()).toHaveLength(3);
   });

   it('reports the same refused file twice in a row', async () => {
      await mountOn('note');
      const file = FILES.unreadable();
      for (let round = 0; round < 2; round += 1) {
         for (const label of [LABELS.importNote, LABELS.updateNote]) {
            choose(label, file);
            expect(await nextToasts()).toEqual([['error', NOTIFY.general.importFailed]]);
         }
      }
   });

   it('asks again for the same update file after a cancel', async () => {
      await mountOn('board');
      const file = FILES.board();
      for (let round = 0; round < 2; round += 1) {
         choose(LABELS.updateBoard, file);
         await dialogText();
         fireEvent.click(screen.getByText(en.Common.cancel));
         await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      }
   });

   it('runs the last button pressed after a cancelled pick', async () => {
      await mountOn('character');
      cancel(LABELS.importCharacter);
      cancel(LABELS.updateCharacter);
      choose(LABELS.importComponent, envelope('GROUP_THEME', card('GROUP_THEME')));
      expect(await nextToasts()).toEqual([['success', NOTIFY.character.componentImported]]);
      expect(tabs()).toHaveLength(1);
      expect(screen.queryByRole('alertdialog')).toBeNull();
   });

   it('lands a second pick made while the first still imports', async () => {
      mount();
      choose(LABELS.importWorkspace, FILES.character());
      choose(LABELS.importWorkspace, FILES.character());
      expect(await nextToasts(2)).toHaveLength(2);
      expect(tabs()).toHaveLength(2);
   });
});

describe('resetting the character', () => {
   it('resets only once confirmed', async () => {
      await mountOn('character');
      fireEvent.click(screen.getByTitle(LABELS.resetCharacter));
      expect(await dialogText()).toBe(`${LABELS.resetConfirmTitle}${LABELS.resetConfirmDescription}${en.Common.cancel}${LABELS.resetConfirmButton}`);
      fireEvent.click(screen.getByText(en.Common.cancel));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(activeName()).toBe('open-character');

      fireEvent.click(screen.getByTitle(LABELS.resetCharacter));
      fireEvent.click(await screen.findByText(LABELS.resetConfirmButton));
      expect(toasts).toEqual([['success', NOTIFY.character.reset]]);
      expect(activeName()).not.toBe('open-character');
   });
});
