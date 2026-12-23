// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { importErrorKey } from '@/lib/utils/importCompatibility';
import { exportActiveNote } from '@/lib/notes/noteExport';
import { applyNoteUpdate, isMarkdownFile, parseNoteUpdateFile } from '@/lib/notes/noteImport';
import { importNote } from '@/lib/notes/noteRepository';
import { getActiveNoteStore } from '@/lib/notes/noteStoreRegistry';
import { reIdNote } from '@/lib/notes/reIdNote';
import { openPickedFile } from './sidebarFiles';

// -- Store and Hook Imports --
import { useTabManagerActions } from '@/lib/character/tabManagerStore';

// -- Type Imports --
import type { Note } from '@/lib/types/board';
import type { ConfirmDialog } from '@/components/organisms/sidebar/SidebarUpdateDialogs';
import type { FileOpeners } from './sidebarFiles';

/**
 * The file commands of a note: export, import, and update in place. `importMarkdown` opens a plain Markdown file
 * as a new note and reports on its own.
 */
export function useNoteFileIO(importMarkdown: (file: File) => Promise<void>) {
   const { t } = useTranslation();
   const { openNoteTab } = useTabManagerActions();
   // Parsed and waiting for the confirm. A Markdown file carries no cover, so it keeps the current one.
   const [pending, setPending] = useState<{ note: Note; replaceCover: boolean } | null>(null);

   const exportFile = () => exportActiveNote(t);

   const openers: FileOpeners = {
      NOTE: async ({ content }) => {
         // A fresh import re-ids, so it can't collide with an open note tab or overwrite an existing row. It
         // lands unlinked, so a first save routes to Save-As.
         const note = reIdNote(content as Note);
         await importNote(note, null);
         await openNoteTab(note.id);
         toast.success(t('Notifications.note.imported'));
      },
   };
   const importFile = (file: File) => (isMarkdownFile(file.name) ? importMarkdown(file) : openPickedFile(file, openers, t));

   const updateFromFile = async (file: File) => {
      const hasNote = !!getActiveNoteStore()?.getState().note;
      try {
         const update = await parseNoteUpdateFile(file);
         if (update && hasNote) setPending(update);
         else toast.error(t('Notifications.general.importFailed'));
      } catch (error) {
         console.error('Failed to read note file:', error);
         toast.error(t(importErrorKey(error)));
      }
   };

   const confirmUpdate = () => {
      const isUpdated = pending !== null && applyNoteUpdate(pending);
      setPending(null);
      if (isUpdated) toast.success(t('Notifications.note.updated'));
   };

   const updateDialog: ConfirmDialog = {
      id: 'note.updateFromFile',
      isOpen: pending !== null,
      title: 'WorkspacePage.SidebarMenu.updateNoteConfirmTitle',
      description: 'WorkspacePage.SidebarMenu.updateNoteConfirmDescription',
      confirmLabel: 'WorkspacePage.SidebarMenu.updateConfirmButton',
      onConfirm: confirmUpdate,
      onClose: () => setPending(null),
   };

   return { openers, exportFile, importFile, updateFromFile, updateDialog };
}
