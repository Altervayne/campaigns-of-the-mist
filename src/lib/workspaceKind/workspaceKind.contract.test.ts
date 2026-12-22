// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { destroyPdf } = vi.hoisted(() => ({ destroyPdf: vi.fn(async () => {}) }));
vi.mock('@/lib/pdf/pdfAssetRepository', () => ({ getPdfBlob: vi.fn(async () => new Blob([new Uint8Array([37, 80, 68, 70])])) }));
vi.mock('@/lib/pdf/pdfjsLoader', () => ({
   loadPdfjs: vi.fn(async () => ({ getDocument: () => ({ promise: Promise.resolve({ numPages: 4 }), destroy: destroyPdf }) })),
}));

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { getCharacter, saveCharacter } from '@/lib/character/characterRepository';
import { SINGLE_ACTIVE_INSTANCE_ID, getActiveCharacterStore, getMenuFallbackInstance, getOrCreateInstance } from '@/lib/character/characterStoreRegistry';
import { createPoi } from '@/lib/maps/mapPinRepository';
import { createRegionWithChild } from '@/lib/maps/mapRegionRepository';
import * as mapCascade from '@/lib/maps/mapCascade';
import { getMap, putMapNode, setMapScale } from '@/lib/maps/mapRepository';
import { getNote, importNote } from '@/lib/notes/noteRepository';
import { getOrCreateNoteInstance } from '@/lib/notes/noteStoreRegistry';
import * as pdfRepository from '@/lib/pdf/pdfRepository';
import { getOrCreatePdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { hasUnsavedWork } from '@/lib/save/hasUnsavedWork';
import { useMapStore } from '@/lib/stores/mapStore';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { getWorkspaceKind, listWorkspaceKinds } from './registry';

// -- Type Imports --
import type { OpenTab, TabType, useTabManagerActions } from '@/lib/character/tabManagerStore';
import type { Board, Note } from '@/lib/types/board';
import type { Character } from '@/lib/types/character';
import type { MapReferenceContent } from '@/lib/types/drawer';
import type { MapNode } from '@/lib/types/map';
import type { PdfDocument } from '@/lib/types/pdf';
import type { PdfInk } from '@/lib/types/pdfAnnotation';

/* The promises every descriptor makes to the tab store, checked against the real tables. */

const ID = 'kind-1';
const ITEM_ID = 'item-1';
/** Longer than every autosave debounce, so a timer left armed has fired. */
const PAST_DEBOUNCE_MS = 600;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** How the suite reaches one kind's stored side. */
interface KindFixture {
   /** The table holding the working row. */
   table: 'notes' | 'boards' | 'characters' | 'pdfDocs' | 'maps';
   /** Writes the working row, matching its drawer item when `linked`. */
   seed: (linked: boolean) => Promise<void>;
   /** Loads the seeded item, for a kind whose `hydrate` only checks its row. */
   load?: () => Promise<void>;
   /** Edits the live document, arming its autosave. */
   edit: (text: string) => void;
   /** The edited text as stored, or `undefined` when the row is gone. */
   readStored: () => Promise<string | undefined>;
   /** The name of the seeded item. */
   name: string;
   /** The tab action a reopened copy goes through. */
   openAction: keyof ReturnType<typeof useTabManagerActions>;
   /** What that action receives for a copy found in the drawer. */
   openArgs: unknown[];
   /** Whether reopening writes the row itself, instead of the tab action's autosave. */
   restoresRow: boolean;
   /** Whether the drawer item points at the rows instead of copying them, so a saved item keeps its row. */
   drawerReferences: boolean;
   /** Whether the kind can hold work its drawer copy does not. */
   canBeUnsaved: boolean;
   /** Whether a flush writes the whole document, so it makes up for an earlier write that failed. */
   flushesWhole: boolean;
}

const board: Board = {
   id: ID, name: 'Seeded', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1,
   items: [{ id: 'pin-1', kind: 'pin', x: 0, y: 0, width: 10, height: 10, z: 0, content: { kind: 'pin', color: '#ffffff' } }],
};
const boardActions = () => getOrCreateBoardInstance(ID).getState().actions;

const fileItem = (type: 'NOTE' | 'FULL_BOARD' | 'FULL_CHARACTER_SHEET' | 'PDF' | 'MAP', content: Note | Board | Character | PdfDocument | MapReferenceContent) =>
   drawerDatabase.items.put({
      id: ITEM_ID, parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'NEUTRAL', type, name: 'Saved', createdAt: 0, updatedAt: 0, content,
   });

const note: Note = { id: ID, title: 'Seeded', body: 'Body' };

const character: Character = {
   id: ID, name: 'Seeded', game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] },
};

const ink = (color: string): PdfInk => ({ id: 'ink-1', kind: 'ink', page: 1, color, createdAt: 1, points: [0.1, 0.1], width: 0.01 });
const inkColor = (doc: Pick<PdfDocument, 'annotations'> | undefined) => doc?.annotations?.['ink-1']?.color;
const pdf: PdfDocument = { id: ID, title: 'Seeded', assetHash: 'hash', coverAssetHash: null, pageCount: 4, annotations: { 'ink-1': ink('Seeded') } };

const map: MapNode = { id: ID, name: 'Seeded', parentMapId: null, order: 0, imageAssetHash: null, dims: null, viewport: null, createdAt: 1, updatedAt: 1 };
const mapState = () => useMapStore.getState();
const mapActions = () => mapState().actions;
/** Points the map store at `id` and waits for its node. */
const showMap = async (id: string) => {
   getWorkspaceKind('map')!.activate(id);
   await vi.waitFor(() => expect(mapState()).toMatchObject({ activeMapId: id, status: 'ready' }));
};

const FIXTURES: Record<TabType, KindFixture> = {
   note: {
      table: 'notes',
      seed: async (linked) => {
         if (linked) await fileItem('NOTE', note);
         await importNote(note, linked ? ITEM_ID : null);
      },
      edit: (text) => getOrCreateNoteInstance(ID).getState().actions.updateBody(text),
      readStored: async () => (await getNote(ID))?.body,
      name: 'Seeded',
      openAction: 'openNoteTab',
      openArgs: [ID],
      restoresRow: true,
      drawerReferences: false,
      canBeUnsaved: true,
      flushesWhole: true,
   },
   board: {
      table: 'boards',
      seed: async (linked) => {
         const saved = { ...board, drawerItemId: linked ? ITEM_ID : null };
         if (linked) await fileItem('FULL_BOARD', saved);
         await importBoard(saved);
      },
      // The rename writes at once and the camera arms the only timer.
      edit: (text) => {
         boardActions().renameBoard(text).catch(() => {});
         boardActions().setViewport({ x: text.length, y: 0, zoom: 1 });
      },
      readStored: async () => (await loadBoard(ID))?.name,
      name: 'Seeded',
      openAction: 'openBoardTab',
      openArgs: [ID],
      restoresRow: true,
      drawerReferences: false,
      canBeUnsaved: true,
      flushesWhole: false,
   },
   character: {
      table: 'characters',
      seed: async (linked) => {
         const saved = { ...character, drawerItemId: linked ? ITEM_ID : undefined };
         if (linked) await fileItem('FULL_CHARACTER_SHEET', saved);
         await saveCharacter(saved);
      },
      edit: (text) => getOrCreateInstance(ID).getState().actions.updateCharacterName(text),
      readStored: async () => (await getCharacter(ID))?.name,
      name: 'Seeded',
      openAction: 'openCharacterTab',
      openArgs: [expect.objectContaining({ id: ID, name: 'Seeded' }), ITEM_ID],
      restoresRow: false,
      drawerReferences: false,
      canBeUnsaved: true,
      flushesWhole: true,
   },
   pdf: {
      table: 'pdfDocs',
      seed: async (linked) => {
         if (linked) await fileItem('PDF', pdf);
         await pdfRepository.importPdf(pdf, linked ? ITEM_ID : null);
      },
      edit: (text) => getOrCreatePdfInstance(ID).getState().actions.addAnnotation(ink(text)),
      readStored: async () => inkColor(await pdfRepository.getPdf(ID)),
      name: 'Seeded',
      openAction: 'openPdfTab',
      openArgs: [ID],
      restoresRow: true,
      drawerReferences: false,
      canBeUnsaved: false,
      flushesWhole: true,
   },
   map: {
      table: 'maps',
      seed: async (linked) => {
         if (linked) await fileItem('MAP', { rootMapId: ID });
         await putMapNode(map);
      },
      load: () => showMap(ID),
      // The rename writes at once and the camera arms the only timer.
      edit: (text) => {
         mapActions().rename(text).catch(() => {});
         mapActions().saveViewport(ID, { x: text.length, y: 0, zoom: 1 });
      },
      readStored: async () => (await getMap(ID))?.name,
      name: 'Seeded',
      openAction: 'openMapTab',
      openArgs: [ID],
      restoresRow: true,
      drawerReferences: true,
      canBeUnsaved: false,
      flushesWhole: false,
   },
};

const clearTables = () =>
   Promise.all([drawerDatabase.characters, drawerDatabase.notes, drawerDatabase.boards, drawerDatabase.boardItems, drawerDatabase.pdfDocs, drawerDatabase.maps, drawerDatabase.mapRegions, drawerDatabase.mapPins, drawerDatabase.items].map((table) => table.clear()));

/** Makes every write to a stored row of `table` fail until the returned call. */
function breakWrites(table: 'boardItems' | 'mapPins' | 'mapRegions' | 'items' | KindFixture['table']): () => void {
   vi.spyOn(console, 'error').mockImplementation(() => {});
   const fail = () => { throw new Error('disk full'); };
   const updating = drawerDatabase[table].hook('updating');
   updating.subscribe(fail);
   return () => updating.unsubscribe(fail);
}

beforeEach(clearTables);

afterEach(async () => {
   vi.restoreAllMocks();
   for (const kind of listWorkspaceKinds()) {
      kind.instanceIds().forEach(kind.dispose);
      kind.activate(null);
   }
   await clearTables();
});

it('finds each kind by its type', () => {
   for (const kind of listWorkspaceKinds()) expect(getWorkspaceKind(kind.type)).toBe(kind);
});

describe.each(listWorkspaceKinds().map((kind) => [kind.type, kind] as const))('the %s kind', (type, kind) => {
   const fixture = FIXTURES[type];
   const tab: OpenTab = { id: ID, type };
   const load = async () => {
      expect(await kind.hydrate(ID)).toBe(true);
      await fixture.load?.();
   };
   /** Whether the row is still stored. */
   const hasRow = async () => (await fixture.readStored()) !== undefined;

   it('resolves a flush only after the row is written', async () => {
      await fixture.seed(true);
      await load();
      fixture.edit('Flushed');

      const order: string[] = [];
      const onUpdate = function (this: { onsuccess?: unknown }) {
         this.onsuccess = () => { order.push('written'); };
      };
      const updating = drawerDatabase[fixture.table].hook('updating');
      updating.subscribe(onUpdate);
      try {
         await kind.flush(ID);
         order.push('resolved');
         await wait(20);
      } finally {
         updating.unsubscribe(onUpdate);
      }

      expect(order).toContain('written');
      expect(order.at(-1)).toBe('resolved');
      expect(await fixture.readStored()).toBe('Flushed');
   });

   it('tells a flush that stored everything from one that did not', async () => {
      expect(await kind.flush(ID)).toBe(true); // nothing loaded
      await fixture.seed(true);
      await load();
      fixture.edit('Stored');
      expect(await kind.flush(ID)).toBe(true);

      const mend = breakWrites(fixture.table);
      try {
         fixture.edit('Lost');
         expect(await kind.flush(ID)).toBe(false);
         expect(await kind.flush(ID)).toBe(false);
      } finally {
         mend();
      }
      expect(await fixture.readStored()).toBe('Stored');
      expect(await kind.flush(ID)).toBe(fixture.flushesWhole);
      expect(await fixture.readStored()).toBe(fixture.flushesWhole ? 'Lost' : 'Stored');

      kind.dispose(ID);
      await load();
      expect(await kind.flush(ID)).toBe(true);
   });

   it('writes a flush that is followed at once by a dispose', async () => {
      await fixture.seed(true);
      await load();
      fixture.edit('Evicted');

      const flushed = kind.flush(ID);
      kind.dispose(ID);
      await flushed;

      expect(kind.instanceIds()).toEqual([]);
      expect(await fixture.readStored()).toBe('Evicted');
   });

   it('flushes nothing for an id with no instance', async () => {
      await kind.flush(ID);
      expect(kind.instanceIds()).toEqual([]);
   });

   it.each([true, false])('leaves no late write that revives a closed row (saved: %s)', async (linked) => {
      await fixture.seed(linked);
      await load();
      fixture.edit('Flushed');
      void kind.flush(ID);
      fixture.edit('Armed');

      const closed = kind.close(ID);
      expect(kind.instanceIds()).toEqual([]);
      await closed;
      const kept = linked && fixture.drawerReferences;
      expect(await hasRow()).toBe(kept);

      await wait(PAST_DEBOUNCE_MS);
      expect(await hasRow()).toBe(kept);
   });

   it('leaves no late write that revives a discarded row', async () => {
      await fixture.seed(true);
      await load();
      fixture.edit('Armed');

      await kind.discard(ID);
      await wait(PAST_DEBOUNCE_MS);
      expect(kind.instanceIds()).toEqual([]);
      expect(await hasRow()).toBe(fixture.drawerReferences);
   });

   it('answers isDirty as hasUnsavedWork does', async () => {
      const edited = fixture.canBeUnsaved;
      const both = async () => [await kind.isDirty(ID), await hasUnsavedWork(tab)];

      expect(await both()).toEqual([false, false]); // no row
      await fixture.seed(true);
      expect(await both()).toEqual([false, false]); // stored, not loaded
      await load();
      expect(await both()).toEqual([false, false]);

      fixture.edit('Edited');
      expect(await both()).toEqual([edited, edited]);
      expect(kind.tabLabel(ID)?.dirty ?? false).toBe(edited);
      await kind.flush(ID);
      kind.dispose(ID);
      expect(await both()).toEqual([edited, edited]); // stored edits, not loaded

      await load();
      kind.markSaved(ID);
      expect(await both()).toEqual([false, false]);
      await drawerDatabase.items.clear();
      expect(await kind.isDirty(ID)).toBe(edited || type === 'pdf'); // its saved copy is gone, and a pdf holds annotations
   });

   it('reports a missing row without creating an instance', async () => {
      expect(await kind.hydrate(ID)).toBe(false);
      expect(kind.isLoaded(ID)).toBe(false);
      expect(kind.tabLabel(ID)).toBeNull();
      expect(kind.readName(tab)).toBe('');
      expect(kind.instanceIds()).toEqual([]);
   });

   it('names a loaded item', async () => {
      await fixture.seed(true);
      await load();
      expect(kind.isLoaded(ID)).toBe(true);
      expect(kind.readName(tab)).toBe(fixture.name);
      expect(kind.tabLabel(ID)?.title).toBe(fixture.name);
   });

   it('finds a closed item in its row, then in the drawer, then nowhere', async () => {
      const open = vi.fn(async () => {});
      const actions = { [fixture.openAction]: open } as unknown as ReturnType<typeof useTabManagerActions>;

      await fixture.seed(true);
      expect(await kind.findStored(ID)).not.toBeNull();

      if (!fixture.drawerReferences) await drawerDatabase[fixture.table].clear();
      await (await kind.findStored(ID))!.reopen(actions);
      expect(open).toHaveBeenCalledWith(...fixture.openArgs);
      expect(await hasRow()).toBe(fixture.restoresRow);
      expect(await kind.isDirty(ID)).toBe(false);

      await clearTables();
      expect(await kind.findStored(ID)).toBeNull();
   });
});

describe('a character', () => {
   const kind = getWorkspaceKind('character')!;

   it('keeps an edit still waiting on its autosave when the instance is dropped', async () => {
      await FIXTURES.character.seed(true);
      await kind.hydrate(ID);
      FIXTURES.character.edit('Pending');
      kind.dispose(ID);

      expect(kind.instanceIds()).toEqual([]);
      await vi.waitFor(async () => expect(await FIXTURES.character.readStored()).toBe('Pending'));
   });

   it('does not write a restored character back', async () => {
      await FIXTURES.character.seed(true);
      const before = await getCharacter(ID);
      await kind.hydrate(ID);
      await wait(PAST_DEBOUNCE_MS);
      expect(await getCharacter(ID)).toEqual(before);
   });

   it('parks on the menu instance, which is not one of its tabs', async () => {
      await FIXTURES.character.seed(true);
      await kind.hydrate(ID);
      kind.activate(ID);
      expect(getActiveCharacterStore()).toBe(getOrCreateInstance(ID));

      kind.activate(null);
      expect(getActiveCharacterStore()).toBe(getMenuFallbackInstance());
      expect(kind.instanceIds()).toEqual([ID]);
      expect(kind.instanceIds()).not.toContain(SINGLE_ACTIVE_INSTANCE_ID);
   });
});

describe('a pdf', () => {
   const kind = getWorkspaceKind('pdf')!;
   const drawerColor = async () => inkColor((await drawerDatabase.items.get(ITEM_ID))?.content as PdfDocument);

   beforeEach(async () => {
      destroyPdf.mockClear();
      await FIXTURES.pdf.seed(true);
   });

   it('shows its tab before the document is loaded', async () => {
      const show = vi.fn(() => expect(getOrCreatePdfInstance(ID).getState().doc).toBeNull());
      await kind.open(ID, show);
      expect(show).toHaveBeenCalledOnce();
      expect(getOrCreatePdfInstance(ID).getState().status).toBe('ready');
   });

   it('resolves a flush once the drawer copy has the stroke', async () => {
      await kind.hydrate(ID);
      FIXTURES.pdf.edit('Stroke');
      await kind.flush(ID);
      expect(await drawerColor()).toBe('Stroke');
   });

   it('waits for an autosave already under way', async () => {
      await kind.hydrate(ID);
      const autosave = pdfRepository.savePdfToLinkedDrawerItem({ ...pdf, annotations: { 'ink-1': ink('Autosave') } }, ITEM_ID);
      const settled = vi.fn();
      void autosave.then(settled);
      FIXTURES.pdf.edit('Latest');
      await kind.flush(ID);
      expect(settled).toHaveBeenCalled();
      expect(await drawerColor()).toBe('Latest');
   });

   it('closes with the last stroke on the drawer copy, and only then deletes the row', async () => {
      await kind.hydrate(ID);
      FIXTURES.pdf.edit('Stroke');

      const order: string[] = [];
      const onSaved = function (this: { onsuccess?: unknown }) { this.onsuccess = () => { order.push('saved'); }; };
      const onDeleted = () => { order.push('deleted'); };
      drawerDatabase.items.hook('updating').subscribe(onSaved);
      drawerDatabase.pdfDocs.hook('deleting').subscribe(onDeleted);
      try {
         const closed = kind.close(ID);
         expect(destroyPdf).toHaveBeenCalledOnce();
         await closed;
      } finally {
         drawerDatabase.items.hook('updating').unsubscribe(onSaved);
         drawerDatabase.pdfDocs.hook('deleting').unsubscribe(onDeleted);
      }

      expect(order).toContain('saved');
      expect(order.indexOf('deleted')).toBe(order.length - 1);
      expect(await drawerColor()).toBe('Stroke');
      expect(await pdfRepository.getPdf(ID)).toBeUndefined();
   });

   it('still deletes the row when the save on close fails', async () => {
      await kind.hydrate(ID);
      FIXTURES.pdf.edit('Lost');
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(pdfRepository, 'savePdfToLinkedDrawerItem').mockRejectedValueOnce(new Error('quota'));

      await kind.close(ID);
      expect(logged).toHaveBeenCalledWith('Pdf flush failed:', expect.any(Error));
      expect(await pdfRepository.getPdf(ID)).toBeUndefined();
      expect(await drawerColor()).toBe('Seeded');
   });

   it('writes nothing when it is discarded', async () => {
      await kind.hydrate(ID);
      FIXTURES.pdf.edit('Dropped');
      await kind.discard(ID);
      await wait(PAST_DEBOUNCE_MS);
      expect(destroyPdf).toHaveBeenCalledOnce();
      expect(await drawerColor()).toBe('Seeded');
      expect(await pdfRepository.getPdf(ID)).toBeUndefined();
   });
});

describe('a map', () => {
   const kind = getWorkspaceKind('map')!;
   const OTHER = 'kind-2';
   const actions = () => useTabManagerStore.getState().actions;
   const saved = async (id: string) => (await getMap(id)) !== undefined;

   /** Adds an owned area to `parentId` and returns it with its map. */
   const addArea = (parentId: string) => createRegionWithChild(parentId, { kind: 'rect' }, { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 });
   /** Descends the shown map into a new area and returns the area's map id. */
   const descend = async () => {
      const { region, child } = await addArea(ID);
      mapActions().enterRegion(region);
      await vi.waitFor(() => expect(mapState().map?.id).toBe(child.id));
      return child.id;
   };

   beforeEach(async () => {
      const store = new Map<string, string>();
      vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key) });
      useTabManagerStore.setState({ openTabs: [], activeTabId: null });
      await FIXTURES.map.seed(false);
      await putMapNode({ ...map, id: OTHER, name: 'Other' });
   });
   afterEach(() => {
      useTabManagerStore.setState({ openTabs: [], activeTabId: null });
      vi.unstubAllGlobals();
   });

   it('goes from one map to another in one move, and comes back to the area left open', async () => {
      await actions().openMapTab(ID);
      await actions().openMapTab(OTHER);
      actions().setActiveTab(ID);
      await vi.waitFor(() => expect(mapState().status).toBe('ready'));
      const area = await descend();

      const pointed: (string | null)[] = [];
      const stop = useMapStore.subscribe(({ activeMapId }, prev) => { if (activeMapId !== prev.activeMapId) pointed.push(activeMapId); });
      actions().setActiveTab(OTHER);
      actions().setActiveTab(ID);
      stop();

      expect(pointed).toEqual([OTHER, ID]);
      await vi.waitFor(() => expect(mapState().map?.id).toBe(area));
   });

   it('keeps the place and the tool when the open map is activated again', async () => {
      await actions().openMapTab(ID);
      await vi.waitFor(() => expect(mapState().status).toBe('ready'));
      await descend();
      mapActions().setTool('region');

      const before = mapState();
      actions().setActiveTab(ID);
      await actions().openMapTab(ID);
      expect(mapState()).toBe(before);
   });

   it('names a tab after the area it shows, and keeps that name in the background', async () => {
      await actions().openMapTab(ID);
      await vi.waitFor(() => expect(mapState().status).toBe('ready'));
      await descend();
      const area = mapState().map!.name;
      const tab = () => useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === ID)!;

      expect(kind.tabLabel(ID)).toEqual({ title: area, game: undefined });
      expect(kind.readName(tab())).toBe(area);
      await actions().openMapTab(OTHER);
      expect(kind.tabLabel(ID)).toBeNull();
      expect(kind.readName(tab())).toBe(area);
      expect(tab().title).toBe(area);
   });

   it('opens no tab for a map that is gone', async () => {
      await actions().openMapTab('gone');
      expect(useTabManagerStore.getState().openTabs).toEqual([]);
   });

   it('checks a row without loading it', async () => {
      await showMap(OTHER);
      expect(await kind.hydrate(ID)).toBe(true);
      expect(kind.isLoaded(ID)).toBe(false);
      await kind.load(ID);
      expect(kind.instanceIds()).toEqual([OTHER]);
   });

   it('waits for an edit already being written, on the shown map or not', async () => {
      const settled = vi.fn();
      void setMapScale(ID, null).then(settled);
      await kind.flush(OTHER);
      expect(settled).toHaveBeenCalled();
   });

   it.each(['close', 'discard'] as const)('keeps the item and every row of a saved map on %s', async (end) => {
      await fileItem('MAP', { rootMapId: ID });
      const { region, child } = await addArea(ID);
      const pin = await createPoi({ mapId: child.id, x: 1, y: 1, name: 'Tavern' });
      await showMap(ID);

      await kind[end](ID);
      expect(await saved(ID)).toBe(true);
      expect(await saved(child.id)).toBe(true);
      expect(await drawerDatabase.mapRegions.get(region.id)).toBeDefined();
      expect(await drawerDatabase.mapPins.get(pin.id)).toBeDefined();
      expect((await drawerDatabase.items.get(ITEM_ID))?.content).toEqual({ rootMapId: ID });
   });

   it.each(['close', 'discard'] as const)('removes the whole tree of an unsaved map on %s, and no other', async (end) => {
      const { child } = await addArea(ID);
      const { child: deep } = await addArea(child.id);
      await createPoi({ mapId: deep.id, x: 1, y: 1, name: 'Tavern' });
      await showMap(ID);

      await kind[end](ID);
      expect(await drawerDatabase.maps.toCollection().primaryKeys()).toEqual([OTHER]);
      expect(await drawerDatabase.mapRegions.count()).toBe(0);
      expect(await drawerDatabase.mapPins.count()).toBe(0);
   });

   it('deletes nothing when the drawer cannot be read on close', async () => {
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(drawerDatabase.items, 'where').mockImplementation(() => { throw new Error('closed'); });
      const deleted = vi.spyOn(mapCascade, 'deleteMapSubtree');
      await kind.close(ID);
      expect(logged).toHaveBeenCalled();
      expect(deleted).not.toHaveBeenCalled();
      expect(await saved(ID)).toBe(true);
   });

   it('closes a background map without touching the active one', async () => {
      await actions().openMapTab(ID);
      await vi.waitFor(() => expect(mapState().status).toBe('ready'));
      await descend();
      await actions().openMapTab(OTHER);
      await vi.waitFor(() => expect(mapState().status).toBe('ready'));

      const before = mapState();
      actions().closeTab(ID);
      await vi.waitFor(async () => expect(await saved(ID)).toBe(false));
      expect(mapState()).toBe(before);
      expect(useTabManagerStore.getState()).toMatchObject({ activeTabId: OTHER, openTabs: [{ id: OTHER }] });

      // A map opened again after its close starts at its root, not where it was left.
      await FIXTURES.map.seed(false);
      await showMap(ID);
      expect(mapState().map?.id).toBe(ID);
   });
});

describe('flushing a map', () => {
   const kind = getWorkspaceKind('map')!;

   beforeEach(async () => {
      await FIXTURES.map.seed(false);
      await putMapNode({ ...map, id: 'other-map' });
   });

   it('keeps reporting a failed edit until the map is loaded again', async () => {
      const pin = await createPoi({ mapId: ID, x: 1, y: 1, name: 'Pier' });
      await showMap(ID);
      const mend = breakWrites('mapPins');
      mapActions().movePin(pin.id, 50, 50);
      expect(await kind.flush(ID)).toBe(false);
      mend();

      await mapActions().updatePoi(pin.id, { name: 'Dock' });
      expect(await kind.flush(ID)).toBe(false);
      await showMap('other-map');
      expect(await kind.flush(ID)).toBe(false);
      expect(await kind.flush('other-map')).toBe(true);
      await showMap(ID);
      expect(await kind.flush(ID)).toBe(true);
   });

   it('saves a camera again after it failed', async () => {
      await showMap(ID);
      const mend = breakWrites('maps');
      mapActions().saveViewport(ID, { x: 5, y: 6, zoom: 2 });
      expect(await kind.flush(ID)).toBe(false);
      mend();
      expect(await kind.flush(ID)).toBe(true);
      expect((await getMap(ID))?.viewport).toEqual({ x: 5, y: 6, zoom: 2 });
   });

   it('waits for every write of an edit, and reports the one that failed', async () => {
      const { region, child } = await createRegionWithChild(ID, { kind: 'rect' }, { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 }, 'Cellar');
      await showMap(ID);
      mapActions().enterRegion(region);
      await vi.waitFor(() => expect(mapState()).toMatchObject({ map: { id: child.id }, status: 'ready' }));

      // Renames the area, then the region it opens from.
      const label = async () => (await drawerDatabase.mapRegions.get(region.id))?.label;
      void mapActions().rename('Vault');
      expect(await kind.flush(ID)).toBe(true);
      expect(await label()).toBe('Vault');

      const mend = breakWrites('mapRegions');
      const failed = expect(mapActions().rename('Crypt')).rejects.toThrow();
      expect(await kind.flush(ID)).toBe(false);
      await failed;
      mend();
      expect((await getMap(child.id))?.name).toBe('Crypt');
      expect(await label()).toBe('Vault');
   });
});

describe('flushing a board', () => {
   const kind = getWorkspaceKind('board')!;
   const storedCamera = async () => (await drawerDatabase.boards.get(ID))?.viewport;

   beforeEach(async () => {
      await FIXTURES.board.seed(true);
      await kind.hydrate(ID);
   });

   it('saves a camera still waiting on its timer, once', async () => {
      boardActions().setViewport({ x: 5, y: 6, zoom: 2 });
      await kind.flush(ID);
      expect(await storedCamera()).toEqual({ x: 5, y: 6, zoom: 2 });

      const { updatedAt } = (await drawerDatabase.boards.get(ID))!;
      await wait(PAST_DEBOUNCE_MS);
      expect((await drawerDatabase.boards.get(ID))!.updatedAt).toBe(updatedAt);
   });

   it('waits for queued commands, an undo, and a direct write', async () => {
      const settled: string[] = [];
      const start = (name: string, write: Promise<unknown>) => void write.then(() => settled.push(name));
      start('move', boardActions().moveItem('pin-1', { x: 40, y: 0 }));
      start('label', boardActions().setItemLabel('pin-1', 'Labelled'));
      start('grid', boardActions().setGrid({ ...getOrCreateBoardInstance(ID).getState().grid }));
      await kind.flush(ID);
      await Promise.resolve();
      expect(settled.sort()).toEqual(['grid', 'label', 'move']);
      expect((await loadBoard(ID))!.items[0]).toMatchObject({ x: 40, label: 'Labelled' });

      void boardActions().undo();
      await kind.flush(ID);
      expect((await loadBoard(ID))!.items[0].label).toBeUndefined();
   });

   it('keeps reporting a failed edit until the board is loaded again', async () => {
      const mend = breakWrites('boardItems');
      const failed = expect(boardActions().moveItem('pin-1', { x: 1, y: 1 })).rejects.toThrow();
      expect(await kind.flush(ID)).toBe(false);
      await failed;
      mend();

      await boardActions().setItemLabel('pin-1', 'Later');
      expect(await kind.flush(ID)).toBe(false);
      await kind.hydrate(ID);
      expect(await kind.flush(ID)).toBe(true);
   });

   it('saves a camera again after it failed', async () => {
      const mend = breakWrites('boards');
      boardActions().setViewport({ x: 5, y: 6, zoom: 2 });
      expect(await kind.flush(ID)).toBe(false);
      mend();
      expect(await kind.flush(ID)).toBe(true);
      expect(await storedCamera()).toEqual({ x: 5, y: 6, zoom: 2 });
   });

   it('forgets a failed rename once a later one is stored', async () => {
      const mend = breakWrites('boards');
      await expect(boardActions().renameBoard('Lost')).rejects.toThrow();
      mend();
      expect(await kind.flush(ID)).toBe(false);
      await boardActions().renameBoard('Kept');
      expect(await kind.flush(ID)).toBe(true);
   });

   it('counts nothing as lost when the item was deleted meanwhile', async () => {
      const failed = expect(boardActions().moveItem('gone', { x: 1, y: 1 })).rejects.toThrow();
      await expect(kind.flush(ID)).resolves.toBe(true);
      await failed;
   });

   it('deletes the items of a closed board with its row', async () => {
      await kind.close(ID);
      expect(await drawerDatabase.boardItems.where('boardId').equals(ID).count()).toBe(0);
   });
});

describe('closing a note a board shows', () => {
   const host: Board = {
      id: 'b1', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1,
      items: [{ id: 't1', kind: 'note', x: 0, y: 0, width: 10, height: 10, z: 0, content: { kind: 'note', mode: 'reference', noteId: ID } }],
   };

   it('keeps the latest content of a never-saved note on the tile', async () => {
      const kind = getWorkspaceKind('note')!;
      await FIXTURES.note.seed(false);
      await importBoard(host);
      await kind.hydrate(ID);
      FIXTURES.note.edit('Latest');

      await kind.close(ID);
      const content = (await loadBoard('b1'))!.items[0].content;
      expect(content).toMatchObject({ mode: 'copy' });
      expect(JSON.stringify(content)).toContain('Latest');
   });

   it('leaves the tile of a saved note linked', async () => {
      const kind = getWorkspaceKind('note')!;
      await FIXTURES.note.seed(true);
      await importBoard(host);
      await kind.hydrate(ID);

      await kind.close(ID);
      expect((await loadBoard('b1'))!.items[0].content).toMatchObject({ mode: 'reference', noteId: ID });
   });
});
