// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorView } from '@codemirror/view';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/board/useBoardMentionMint', () => ({ useBoardMentionMint: () => vi.fn() }));

class ResizeObserverStub {
   observe() {}
   unobserve() {}
   disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;

// -- Local Imports --
import { NoteEditor } from '@/components/organisms/note/NoteEditor';
import { DrawerJournalWindowBody } from '@/components/organisms/element-window/bodies/DrawerJournalWindowBody';
import { useInputDebouncer } from '@/hooks/useInputDebouncer';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { getCharacter, saveCharacter } from '@/lib/character/characterRepository';
import { getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { getOrCreateInstance } from '@/lib/character/characterStoreRegistry';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { getItem } from '@/lib/drawer/drawerRepository';
import { createDrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import { DRAWER_JOURNAL_FOOTPRINT } from '@/lib/elementWindow/elementWindowSize';
import { getNote, importNote } from '@/lib/notes/noteRepository';
import { getOrCreateNoteInstance } from '@/lib/notes/noteStoreRegistry';
import { registerBufferedEdit } from '@/lib/save/bufferedEdits';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { flushAll } from './flushAll';
import { WORKSPACE_KINDS, listWorkspaceKinds } from './registry';

// -- Type Imports --
import type { ComponentProps } from 'react';
import type { TransactionSpec } from '@codemirror/state';
import type { Journal } from '@/lib/types/board';
import type { Character } from '@/lib/types/character';

const character: Character = {
   id: 'char-1', name: 'Kael', game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] },
};
const journal: Journal = { id: 'j1', title: 'Log', pages: [{ id: 'p1', text: 'Day nine.' }], bookmarks: [] };

const noteActions = () => getOrCreateNoteInstance('note-1').getState().actions;
const boardActions = () => getOrCreateBoardInstance('board-1').getState().actions;
const characterActions = () => getOrCreateInstance('char-1').getState().actions;
const clearTables = () => Promise.all([drawerDatabase.notes, drawerDatabase.boards, drawerDatabase.boardItems, drawerDatabase.characters, drawerDatabase.items].map((table) => table.clear()));

/** Makes every write to a stored row of `table` fail until the returned call. */
function breakWrites(table: 'notes' | 'items'): () => void {
   const fail = () => { throw new Error('disk full'); };
   const updating = drawerDatabase[table].hook('updating');
   updating.subscribe(fail);
   return () => updating.unsubscribe(fail);
}

beforeEach(async () => {
   await clearTables();
   await importNote({ id: 'note-1', title: 'Rumours', body: 'old' }, null);
   await importBoard({ id: 'board-1', name: 'Docks', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1, items: [] });
   await saveCharacter(character);
   await WORKSPACE_KINDS.note.hydrate('note-1');
   await WORKSPACE_KINDS.board.hydrate('board-1');
   await WORKSPACE_KINDS.character.hydrate('char-1');
});

afterEach(async () => {
   cleanup();
   vi.restoreAllMocks();
   for (const kind of listWorkspaceKinds()) kind.instanceIds().forEach(kind.dispose);
   await clearTables();
});

const callbacks = new Proxy({}, { get: () => () => {} }) as never;

/** The note editor over the open note, with the body buffer its surface gives it. */
function NoteBody({ live }: { live: boolean }) {
   const body = getOrCreateNoteInstance('note-1')((state) => state.note?.body ?? '');
   const [value, setValue] = useInputDebouncer(body, noteActions().updateBody);
   const props: ComponentProps<typeof NoteEditor> = {
      value, onChange: setValue, title: '', onTitleChange: () => {}, onCoverChange: () => {}, onHistoryChange: () => {}, live,
      coverController: callbacks, formatController: callbacks, linkEditController: callbacks, tableController: { labels: {}, openContextMenu: () => {} } as never, linkTooltips: { dead: '', maps: '', pdfs: '', newer: '' },
   };
   return <NoteEditor {...props} />;
}

/** A sink over the stored drawer row, as an element window makes one. */
const drawerSink = () => createDrawerItemSink({
   itemId: 'item-1',
   readStored: getItem,
   execute: (id, content) => useDrawerStore.getState().actions.updateItem(id, content),
});
const putJournalItem = () => drawerDatabase.items.put({
   id: 'item-1', parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'NEUTRAL', type: 'JOURNAL', name: 'Log', createdAt: 0, updatedAt: 0, content: journal,
});

/** Edits one item of three kinds, leaving the note and the character on their timers. */
function editAll(): void {
   noteActions().updateBody('new');
   characterActions().updateCharacterName('Kael the Bold');
   boardActions().renameBoard('Harbour').catch(() => {});
}

describe('flushAll', () => {
   it('stores every open item and returns nothing', async () => {
      editAll();
      expect(await flushAll()).toEqual([]);
      expect((await getNote('note-1'))?.body).toBe('new');
      expect((await getCharacter('char-1'))?.name).toBe('Kael the Bold');
      expect((await loadBoard('board-1'))?.name).toBe('Harbour');
   });

   it('names the one item that failed and stores the others', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const mend = breakWrites('notes');
      editAll();
      expect(await flushAll()).toEqual([{ id: 'note-1', type: 'note', name: 'Rumours' }]);
      expect((await getCharacter('char-1'))?.name).toBe('Kael the Bold');
      expect((await loadBoard('board-1'))?.name).toBe('Harbour');

      mend();
      expect(await flushAll()).toEqual([]);
      expect((await getNote('note-1'))?.body).toBe('new');
   });

   it('goes on when a kind or a field throws', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(WORKSPACE_KINDS.board, 'flush').mockImplementation(() => { throw new Error('broken'); });
      const unregister = registerBufferedEdit(() => { throw new Error('broken'); });
      editAll();
      expect(await flushAll()).toEqual([{ id: 'board-1', type: 'board', name: 'Harbour' }]);
      unregister();
      expect((await getNote('note-1'))?.body).toBe('new');
      expect((await getCharacter('char-1'))?.name).toBe('Kael the Bold');
   });

   it('stores what the note editor still holds, without leaving it', async () => {
      const { container } = render(<NoteBody live={false} />);
      const view = EditorView.findFromDOM(container.querySelector<HTMLElement>('.cm-editor')!)!;
      view.focus();
      act(() => view.dispatch({ changes: { from: view.state.doc.length, insert: ' and typed last' } }));
      expect(getOrCreateNoteInstance('note-1').getState().note?.body).toBe('old');
      const focused = document.activeElement;

      expect(await flushAll()).toEqual([]);
      expect((await getNote('note-1'))?.body).toBe('old and typed last');
      expect(EditorView.findFromDOM(container.querySelector<HTMLElement>('.cm-editor')!)).toBe(view);
      expect(document.activeElement).toBe(focused);
   });

   it('stores the table cell being typed in, with an edit elsewhere in the body', async () => {
      noteActions().updateBody('Cast\n\n| Name | Role |\n| --- | --- |\n| Kael | Smith |\n\nEnd');
      const { container } = render(<NoteBody live />);
      const view = EditorView.findFromDOM(container.querySelector<HTMLElement>('.cm-editor')!)!;
      act(() => view.dispatch({ changes: { from: 0, insert: 'The ' } }));
      const cell = container.querySelector<HTMLElement>('.cm-note-table-cell[data-row="0"][data-col="1"]')!;
      cell.tabIndex = -1; // jsdom does not focus an editable element otherwise
      cell.focus();
      expect(document.activeElement).toBe(cell);
      cell.textContent = 'Warden';

      expect(await flushAll()).toEqual([]);
      const stored = (await getNote('note-1'))?.body;
      expect(stored).toMatch(/^The Cast\n/);
      expect(stored).toContain('Warden');
      expect(stored).not.toContain('Smith');
      expect(view.state.doc.toString()).toBe(stored);
   });

   it('ignores the blur a table cell gets while its table is rebuilt', async () => {
      noteActions().updateBody('| Name | Role |\n| --- | --- |\n| Kael | Smith |');
      const { container } = render(<NoteBody live />);
      const view = EditorView.findFromDOM(container.querySelector<HTMLElement>('.cm-editor')!)!;
      const cell = container.querySelector<HTMLElement>('.cm-note-table-cell[data-row="0"][data-col="1"]')!;
      cell.tabIndex = -1;
      cell.focus();
      cell.textContent = 'Warden';

      // A browser blurs the focused cell as the rebuild removes it; jsdom does not.
      const dispatch = view.dispatch.bind(view) as (spec: TransactionSpec) => void;
      let blurred = false;
      const spy = vi.spyOn(view, 'dispatch').mockImplementation(((spec: TransactionSpec) => {
         if (!blurred) {
            blurred = true;
            cell.dispatchEvent(new FocusEvent('blur'));
         }
         dispatch(spec);
      }) as typeof view.dispatch);

      expect(await flushAll()).toEqual([]);
      expect(blurred).toBe(true);
      expect(spy).toHaveBeenCalledTimes(1);
      expect((await getNote('note-1'))?.body).toContain('Warden');
   });

   it('does not report a drawer row deleted since its write failed, but reports one it cannot read', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await putJournalItem();
      const mend = breakWrites('items');
      await drawerSink().commit({ ...journal, title: 'Lost' });
      mend();

      const read = vi.spyOn(drawerDatabase.items, 'get').mockRejectedValue(new Error('unreadable'));
      expect(await flushAll()).toEqual([{ id: 'item-1', type: 'drawerItem', name: '' }]);
      read.mockRestore();
      expect(await flushAll()).toEqual([{ id: 'item-1', type: 'drawerItem', name: 'Log' }]);

      await drawerDatabase.items.delete('item-1');
      expect(await flushAll()).toEqual([]);
      // A row that comes back later holds no failed write.
      await putJournalItem();
      expect(await flushAll()).toEqual([]);
   });

   it('stores what an element window on a drawer item still holds, and reports it when it cannot', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await putJournalItem();
      const sink = drawerSink();
      render(
         <DrawerJournalWindowBody windowKey="drawerItem:item-1" journal={journal} editing footprint={DRAWER_JOURNAL_FOOTPRINT} sink={sink} onCommit={(next) => { void sink.commit(next); }} actionsSlot={null} />,
      );
      const page = screen.getByPlaceholderText<HTMLTextAreaElement>('BoardView.journalPlaceholder');
      const storedText = async () => ((await getItem('item-1'))?.content as Journal).pages[0].text;

      const mend = breakWrites('items');
      fireEvent.change(page, { target: { value: 'Lost.' } });
      expect(await flushAll()).toEqual([{ id: 'item-1', type: 'drawerItem', name: 'Log' }]);
      expect(await storedText()).toBe('Day nine.');
      mend();

      fireEvent.change(page, { target: { value: 'Day ten.' } });
      expect(await flushAll()).toEqual([]);
      expect(await storedText()).toBe('Day ten.');
      expect(page.isConnected).toBe(true);
   });
});
