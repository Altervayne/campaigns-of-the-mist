// -- Store Registry Imports --
import { disposePdfInstance, getActivePdfStore, getOrCreatePdfInstance, getPdfInstanceIds, peekPdfInstance, setActivePdfInstance } from '@/lib/pdf/pdfStoreRegistry';

// -- Repository Imports --
import { deletePdf, getPdf, importPdf } from '@/lib/pdf/pdfRepository';
import { getItem, getPdfItemIdMap } from '@/lib/drawer/drawerRepository';
import { checkUnsavedWork } from '@/lib/save/checkUnsavedWork';
import { drawerItemExists } from '@/lib/save/deriveUnsavedFlag';

// -- Utils Imports --
import { hasAnnotations } from '@/lib/pdf/annotations';

// -- Type Imports --
import type { PdfDocument } from '@/lib/types/pdf';
import type { WorkspaceKind } from './workspaceKind';

async function hydrate(id: string): Promise<boolean> {
   if (!(await getPdf(id))) return false;
   await getOrCreatePdfInstance(id).getState().actions.hydrate(id);
   return true;
}

/**
 * Saves a loaded pdf again: closing drops its instance, so annotations that cannot be stored would go with it.
 * The row then holds the latest ones, loaded or not. It goes too, so they are lost without a drawer item.
 */
async function hasUnsavedPdf(id: string): Promise<boolean> {
   const stored = await peekPdfInstance(id)?.getState().actions.flush();
   if (stored === false) return true;
   const record = await getPdf(id);
   if (!hasAnnotations(record)) return false;
   return !record?.drawerItemId || !(await drawerItemExists(record.drawerItemId));
}

/**
 * PDFs: only annotations change, and they autosave to the row and the drawer copy, so a pdf is unsaved only when
 * that fails or the drawer copy is gone.
 */
export const pdfKind = {
   type: 'pdf',
   supportedOnMobile: false,
   mobileWeight: 1,
   linkTrail: 'afterOpen',
   contributions: [
      { id: 'pdf.save', capability: 'save', icon: 'save', label: 'WorkspacePage.SidebarMenu.savePdfToDrawer', order: 1, section: 'file' },
      { id: 'pdf.exportFile', capability: 'exportFile', icon: 'upload', label: 'WorkspacePage.SidebarMenu.exportPdf', order: 2, section: 'file' },
      { id: 'pdf.exportAnnotations', capability: 'exportAnnotations', icon: 'highlighter', label: 'WorkspacePage.SidebarMenu.exportPdfAnnotations', order: 3, section: 'file' },
      { id: 'pdf.applyAnnotations', capability: 'applyAnnotations', icon: 'fileDown', label: 'WorkspacePage.SidebarMenu.applyPdfAnnotations', order: 4, section: 'file' },
   ],

   open: async (id, show) => {
      const instance = getOrCreatePdfInstance(id);
      // Shown before the slow parse, so opening a big rulebook reads as loading rather than a frozen drag.
      show();
      await instance.getState().actions.hydrate(id);
   },
   findStored: async (id) => {
      if (await getPdf(id)) return { reopen: (actions) => actions.openPdfTab(id) };

      const drawerItemId = (await getPdfItemIdMap()).get(id);
      const item = drawerItemId ? await getItem(drawerItemId) : undefined;
      if (!item || !drawerItemId) return null;
      return {
         reopen: async (actions) => {
            await importPdf(item.content as PdfDocument, drawerItemId);
            await actions.openPdfTab(id);
         },
      };
   },

   showPage: (page) => void getActivePdfStore()?.getState().actions.requestPage(page),

   hydrate,
   load: async (id) => void (await hydrate(id)),
   ensureInstance: (id) => void getOrCreatePdfInstance(id),
   isLoaded: (id) => (peekPdfInstance(id)?.getState().pdfId ?? null) !== null,
   instanceIds: () => getPdfInstanceIds(),
   activate: (id) => setActivePdfInstance(id),
   undoTarget: () => {
      const store = getActivePdfStore();
      return store && {
         canUndo: () => store.getState().undoStack.length > 0,
         canRedo: () => store.getState().redoStack.length > 0,
         undo: () => store.getState().actions.undo(),
         redo: () => store.getState().actions.redo(),
      };
   },

   readName: ({ id }) => peekPdfInstance(id)?.getState().doc?.title ?? '',
   tabLabel: (id) => {
      const doc = peekPdfInstance(id)?.getState().doc;
      return doc ? { title: doc.title, game: undefined, dirty: false } : null;
   },
   isDirty: (id) => checkUnsavedWork(() => hasUnsavedPdf(id)),

   markSaved: () => {},
   flush: (id) => peekPdfInstance(id)?.getState().actions.flush() ?? Promise.resolve(true),
   dispose: (id) => disposePdfInstance(id),
   close: async (id) => {
      // The drawer copy is the durable source, so pending annotations reach it before the row goes. The flush
      // captures the document before it returns, which lets the dispose free the pdf.js worker at once. The
      // bytes in `pdfAssets` are left for the asset sweep.
      const flushed = peekPdfInstance(id)?.getState().actions.flush();
      disposePdfInstance(id);
      try {
         await flushed;
         await deletePdf(id);
      } catch (error) {
         console.error('Failed to flush/reap closed pdf record:', error);
      }
   },
   discard: (id) => {
      disposePdfInstance(id);
      return deletePdf(id);
   },
} satisfies WorkspaceKind;
