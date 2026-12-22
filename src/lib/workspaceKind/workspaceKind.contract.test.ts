// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { getNote, importNote } from '@/lib/notes/noteRepository';
import { getOrCreateNoteInstance } from '@/lib/notes/noteStoreRegistry';
import { hasUnsavedWork } from '@/lib/save/hasUnsavedWork';
import { getWorkspaceKind, listWorkspaceKinds } from './registry';

// -- Type Imports --
import type { OpenTab, TabType, useTabManagerActions } from '@/lib/character/tabManagerStore';
import type { Board, Note } from '@/lib/types/board';

/* The promises every descriptor makes to the tab store, checked against the real tables. */

const ID = 'kind-1';
const ITEM_ID = 'item-1';
/** Longer than every autosave debounce, so a timer left armed has fired. */
const PAST_DEBOUNCE_MS = 600;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** How the suite reaches one kind's stored side. */
interface KindFixture {
   /** The table holding the working row. */
   table: 'notes';
   /** Writes the working row, matching its drawer item when `linked`. */
   seed: (linked: boolean) => Promise<void>;
   /** Edits the live document, arming its autosave. */
   edit: (text: string) => void;
   /** The edited text as stored, or `undefined` when the row is gone. */
   readStored: () => Promise<string | undefined>;
   /** The name of the seeded item. */
   name: string;
   /** The tab action a reopened copy goes through. */
   openAction: keyof ReturnType<typeof useTabManagerActions>;
}

const note: Note = { id: ID, title: 'Seeded', body: 'Body' };

const FIXTURES: Partial<Record<TabType, KindFixture>> = {
   note: {
      table: 'notes',
      seed: async (linked) => {
         if (linked) {
            await drawerDatabase.items.put({
               id: ITEM_ID, parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'NEUTRAL', type: 'NOTE', name: 'Saved', createdAt: 0, updatedAt: 0, content: note,
            });
         }
         await importNote(note, linked ? ITEM_ID : null);
      },
      edit: (text) => getOrCreateNoteInstance(ID).getState().actions.updateBody(text),
      readStored: async () => (await getNote(ID))?.body,
      name: 'Seeded',
      openAction: 'openNoteTab',
   },
};

const clearTables = () =>
   Promise.all([drawerDatabase.notes, drawerDatabase.boards, drawerDatabase.boardItems, drawerDatabase.items].map((table) => table.clear()));

beforeEach(clearTables);

afterEach(async () => {
   vi.restoreAllMocks();
   for (const kind of listWorkspaceKinds()) {
      kind.instanceIds().forEach(kind.dispose);
      kind.activate(null);
   }
   await clearTables();
});

it('has a fixture for every registered kind', () => {
   expect(listWorkspaceKinds().filter((kind) => !FIXTURES[kind.type])).toEqual([]);
});

it('finds each kind by its type, and none for an unknown one', () => {
   for (const kind of listWorkspaceKinds()) expect(getWorkspaceKind(kind.type)).toBe(kind);
   expect(getWorkspaceKind('constructor' as TabType)).toBeUndefined();
});

describe.each(listWorkspaceKinds().map((kind) => [kind.type, kind] as const))('the %s kind', (type, kind) => {
   const fixture = FIXTURES[type]!;
   const tab: OpenTab = { id: ID, type };

   it('resolves a flush only after the row is written', async () => {
      await fixture.seed(true);
      await kind.hydrate(ID);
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
      } finally {
         updating.unsubscribe(onUpdate);
      }

      expect(order).toEqual(['written', 'resolved']);
      expect(await fixture.readStored()).toBe('Flushed');
   });

   it('writes a flush that is followed at once by a dispose', async () => {
      await fixture.seed(true);
      await kind.hydrate(ID);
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
      await kind.hydrate(ID);
      fixture.edit('Flushed');
      void kind.flush(ID);
      fixture.edit('Armed');

      const closed = kind.close(ID);
      expect(kind.instanceIds()).toEqual([]);
      await closed;
      expect(await fixture.readStored()).toBeUndefined();

      await wait(PAST_DEBOUNCE_MS);
      expect(await fixture.readStored()).toBeUndefined();
   });

   it('leaves no late write that revives a discarded row', async () => {
      await fixture.seed(true);
      await kind.hydrate(ID);
      fixture.edit('Armed');

      await kind.discard(ID);
      await wait(PAST_DEBOUNCE_MS);
      expect(kind.instanceIds()).toEqual([]);
      expect(await fixture.readStored()).toBeUndefined();
   });

   it('answers isDirty as hasUnsavedWork does', async () => {
      const both = async () => [await kind.isDirty(ID), await hasUnsavedWork(tab)];

      expect(await both()).toEqual([false, false]); // no row
      await fixture.seed(true);
      expect(await both()).toEqual([false, false]); // stored, not loaded
      await kind.hydrate(ID);
      expect(await both()).toEqual([false, false]);

      fixture.edit('Edited');
      expect(await both()).toEqual([true, true]);
      expect(kind.tabLabel(ID)?.dirty).toBe(true);
      await kind.flush(ID);
      kind.dispose(ID);
      expect(await both()).toEqual([true, true]); // stored edits, not loaded

      await kind.hydrate(ID);
      kind.markSaved(ID);
      expect(await both()).toEqual([false, false]);
      await drawerDatabase.items.clear();
      expect(await kind.isDirty(ID)).toBe(true); // its saved copy is gone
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
      expect(await kind.hydrate(ID)).toBe(true);
      expect(kind.isLoaded(ID)).toBe(true);
      expect(kind.readName(tab)).toBe(fixture.name);
      expect(kind.tabLabel(ID)?.title).toBe(fixture.name);
   });

   it('finds a closed item in its row, then in the drawer, then nowhere', async () => {
      const open = vi.fn(async () => {});
      const actions = { [fixture.openAction]: open } as unknown as ReturnType<typeof useTabManagerActions>;

      await fixture.seed(true);
      expect(await kind.findStored(ID)).not.toBeNull();

      await drawerDatabase[fixture.table].clear();
      await (await kind.findStored(ID))!.reopen(actions);
      expect(open).toHaveBeenCalledWith(ID);
      expect(await fixture.readStored()).toBeDefined();
      expect(await kind.isDirty(ID)).toBe(false);

      await clearTables();
      expect(await kind.findStored(ID)).toBeNull();
   });
});

describe('closing a note a board shows', () => {
   const board: Board = {
      id: 'b1', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1,
      items: [{ id: 't1', kind: 'note', x: 0, y: 0, width: 10, height: 10, z: 0, content: { kind: 'note', mode: 'reference', noteId: ID } }],
   };

   it('keeps the latest content of a never-saved note on the tile', async () => {
      const kind = getWorkspaceKind('note')!;
      await FIXTURES.note!.seed(false);
      await importBoard(board);
      await kind.hydrate(ID);
      FIXTURES.note!.edit('Latest');

      await kind.close(ID);
      const content = (await loadBoard('b1'))!.items[0].content;
      expect(content).toMatchObject({ mode: 'copy' });
      expect(JSON.stringify(content)).toContain('Latest');
   });

   it('leaves the tile of a saved note linked', async () => {
      const kind = getWorkspaceKind('note')!;
      await FIXTURES.note!.seed(true);
      await importBoard(board);
      await kind.hydrate(ID);

      await kind.close(ID);
      expect((await loadBoard('b1'))!.items[0].content).toMatchObject({ mode: 'reference', noteId: ID });
   });
});
