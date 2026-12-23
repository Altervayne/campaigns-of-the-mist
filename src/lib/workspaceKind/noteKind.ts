// -- Store Registry Imports --
import { disposeNoteInstance, getNoteInstanceIds, getOrCreateNoteInstance, peekNoteInstance, setActiveNoteInstance } from '@/lib/notes/noteStoreRegistry';

// -- Repository Imports --
import { createNote, deleteNote, getNote, importNote } from '@/lib/notes/noteRepository';
import { recordToNote } from '@/lib/notes/noteRecords';
import { getItem, getNoteItemIdMap } from '@/lib/drawer/drawerRepository';
import { refreezeDrawerlessNoteReferences } from '@/lib/board/refreezeNoteReferences';
import { hasUnsavedWork } from '@/lib/save/hasUnsavedWork';

// -- Utils Imports --
import { ACCEPT_NOTE_IMPORT } from '@/lib/utils/fileAccept';

// -- Type Imports --
import type { Note } from '@/lib/types/board';
import type { StoredCopy, WorkspaceKind } from './workspaceKind';

const load = (id: string): Promise<void> => getOrCreateNoteInstance(id).getState().actions.hydrate(id);

/** A closed note, ready to import back into its working row and open. */
const storedCopy = (id: string, note: Note, drawerItemId: string | null): StoredCopy => ({
   reopen: (actions) => importNote(note, drawerItemId).then(() => actions.openNoteTab(id)),
});

/** Notes: no persistence handle, the note store debounce-saves onto its row. */
export const noteKind = {
   type: 'note',
   supportedOnMobile: true,
   // Heavier than a character: cover and inline images.
   mobileWeight: 2,
   linkTrail: 'beforeOpen',
   importAccepts: ACCEPT_NOTE_IMPORT,
   contributions: [
      { id: 'note.save', capability: 'save', icon: 'save', label: 'WorkspacePage.SidebarMenu.saveNoteToDrawer', order: 1, section: 'file' },
      { id: 'note.saveAs', capability: 'saveAs', icon: 'saveAll', label: 'WorkspacePage.SidebarMenu.saveNoteToDrawerAs', order: 2, section: 'file' },
      { id: 'note.exportFile', capability: 'exportFile', icon: 'upload', label: 'WorkspacePage.SidebarMenu.exportNote', order: 3, section: 'file' },
      { id: 'note.importFile', capability: 'importFile', icon: 'download', label: 'WorkspacePage.SidebarMenu.importNote', order: 4, section: 'file' },
      { id: 'note.exportMarkdown', capability: 'exportMarkdown', icon: 'fileUp', label: 'WorkspacePage.SidebarMenu.exportNoteMarkdown', order: 5, section: 'file' },
      { id: 'note.updateFromFile', capability: 'updateFromFile', icon: 'refresh', label: 'WorkspacePage.SidebarMenu.updateNote', order: 6, section: 'file' },
   ],

   create: async () => (await createNote()).id,
   open: async (id, show) => {
      await load(id);
      show();
   },
   findStored: async (id) => {
      const record = await getNote(id);
      if (record) return storedCopy(id, recordToNote(record), record.drawerItemId ?? null);

      const drawerItemId = (await getNoteItemIdMap()).get(id);
      const item = drawerItemId ? await getItem(drawerItemId) : undefined;
      return item && drawerItemId ? storedCopy(id, item.content as Note, drawerItemId) : null;
   },

   hydrate: async (id) => {
      if (!(await getNote(id))) return false;
      await load(id);
      return true;
   },
   load,
   ensureInstance: (id) => void getOrCreateNoteInstance(id),
   isLoaded: (id) => (peekNoteInstance(id)?.getState().noteId ?? null) !== null,
   instanceIds: getNoteInstanceIds,
   activate: setActiveNoteInstance,
   // The editor owns the note's undo.
   undoTarget: () => null,

   readName: ({ id }) => peekNoteInstance(id)?.getState().note?.title ?? '',
   tabLabel: (id) => {
      const state = peekNoteInstance(id)?.getState();
      return state?.note ? { title: state.note.title, game: undefined, dirty: state.hasUnsavedChanges } : null;
   },
   isDirty: (id) => hasUnsavedWork({ id, type: 'note' }),

   markSaved: (id) => getOrCreateNoteInstance(id).getState().actions.setHasUnsavedChanges(false),
   flush: (id) => peekNoteInstance(id)?.getState().actions.flush() ?? Promise.resolve(true),
   dispose: disposeNoteInstance,
   close: async (id) => {
      // The editor flushes on unmount, so the live note holds the latest content.
      const { drawerItemId, note } = getOrCreateNoteInstance(id).getState();
      disposeNoteInstance(id);
      try {
         // Board tiles resolve a saved note through its drawer item. A never-saved note has none, so its tiles
         // become self-contained copies before the row goes.
         if (!drawerItemId && note) await refreezeDrawerlessNoteReferences(id, note);
         await deleteNote(id);
      } catch (error) {
         console.error('Failed to re-freeze/reap closed note record:', error);
      }
   },
   discard: (id) => {
      disposeNoteInstance(id);
      return deleteNote(id);
   },
} satisfies WorkspaceKind;
