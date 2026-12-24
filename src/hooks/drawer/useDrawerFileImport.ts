// -- React Imports --
import { useRef, useCallback, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Hook Imports --
import { useFileDrop } from '@/hooks/useFileDrop';

// -- Utils Imports --
import { FEATURE_DRAWER } from '@/features/drawer';
import { deriveDrawerFolderName, readFileAsText } from '@/lib/utils/export-import';
import { importErrorKey } from '@/lib/utils/importCompatibility';
import { importDrawerData } from '@/lib/drawer/importDrawerData';
import { toastWithLeftOut } from '@/lib/keptFiles/leftOutToast';
import { rawPdfSource, readDrawerFile, toKeptFile } from '@/lib/keptFiles/readDrawerFile';
import { noteFromMarkdown } from '@/lib/notes/noteMarkdownFile';
import { ACCEPT_DRAWER_IMPORT } from '@/lib/utils/fileAccept';
import { estimateStorageUsage, STORAGE_SOFT_CAP_BYTES } from '@/lib/assets/assetGarbageCollector';

// -- Store Imports --
import { useDrawerActions } from '@/lib/stores/drawerStore';
import { exportStoredDrawer } from '@/lib/drawer/exportDrawerTree';

// -- Type Imports --
import type { ExportableItemType } from '@/lib/utils/export-import';
import type { KeptSource } from '@/lib/utils/importCompatibility';

function successKey(type: ExportableItemType): string {
   if (type === 'FULL_DRAWER') return 'Notifications.drawer.importedAsFolder';
   return type === 'FULL_MAP' ? 'Notifications.map.fileImported' : 'Notifications.drawer.importSuccess';
}

/**
 * Owns the Drawer's file import and export.
 *
 * Handles dropped or picked .cotm/.json files: a full drawer replaces the
 * current drawer, while a folder or item is imported into the currently open
 * folder. A file this version cannot open is kept as is in that folder. Exposes root props for the drag-and-drop zone, a change
 * handler for the hidden file input (which it resets via `formRef` after a pick),
 * and a full-drawer export handler. Owns `fileInputRef` (bound to the hidden file
 * input and triggered by the import button) so the file-picker ref is dedicated
 * to the import flow and never shared with the modification-window input.
 *
 * @param currentFolderId - The currently open folder, used as the import
 *   destination for imported folders and items.
 * @returns The dropzone root props and active-drag flag, the file-input change
 *   and drawer-export handlers, and the form/file-input refs bound to the hidden
 *   import form and its file input.
 */
export function useDrawerFileImport(currentFolderId: string | null) {
   const { t: tNotifications } = useTranslation();
   const actions = useDrawerActions();
   const { addImportedItem, addKeptFile, reloadCurrentFolder } = actions;

   const formRef = useRef<HTMLFormElement>(null);
   const fileInputRef = useRef<HTMLInputElement>(null);

   /** Files `file` whole. Nothing is stored when it fails. */
   const keepFile = useCallback(async (file: File, source: KeptSource) => {
      try {
         await addKeptFile(await toKeptFile(file, source), currentFolderId ?? undefined);
         toast.success(tNotifications('Notifications.drawer.fileKept'));
      } catch (error) {
         toast.error(tNotifications('Notifications.drawer.fileNotKept'));
         console.error('Failed to keep file:', error);
      }
   }, [addKeptFile, currentFolderId, tNotifications]);

   const processFile = useCallback(async (file?: File) => {
      if (!file) return;

      try {
         // Markdown imports as a note item. Checked FIRST: `importFromFile` parses JSON and would throw
         // on a `.md`. Notes are game-agnostic (NEUTRAL), so it drops into the open folder like any item.
         const name = file.name.toLowerCase();
         if (name.endsWith('.md') || name.endsWith('.markdown')) {
            const note = noteFromMarkdown(await readFileAsText(file), file.name);
            await addImportedItem(note, 'NOTE', 'NEUTRAL', currentFolderId ?? undefined);
            toast.success(tNotifications('Notifications.drawer.importSuccess'));
            return;
         }

         // A PDF files as a game-agnostic drawer item, its bytes stored content-addressed. Parse FIRST so a
         // corrupt or encrypted PDF throws before any asset is stored - no orphan bytes, no item. Parsing +
         // hashing + storing a rulebook takes real time, so a loading toast stands in for it, then resolves.
         if (name.endsWith('.pdf')) {
            const { importPdf } = FEATURE_DRAWER;
            if (!importPdf) {
               const source = await rawPdfSource(file);
               if (source) await keepFile(file, source);
               else toast.error(tNotifications('Notifications.general.importFailed'));
               return;
            }
            const toastId = toast.loading(tNotifications('Notifications.pdf.importing'));
            try {
               const pdfDoc = await importPdf(file);
               await addImportedItem(pdfDoc, 'PDF', 'NEUTRAL', currentFolderId ?? undefined);
               toast.success(tNotifications('Notifications.drawer.importSuccess'), { id: toastId });
               // PDFs are the first tens-of-MB item, so a few rulebooks approach the soft cap. A gentle,
               // non-blocking heads-up points at "Reclaim space" in settings; there is no hard size cap.
               const usage = await estimateStorageUsage();
               if (usage !== null && usage > STORAGE_SOFT_CAP_BYTES) {
                  toast(tNotifications('Notifications.pdf.storageHigh'));
               }
            } catch {
               toast.error(tNotifications('Notifications.general.importFailed'), { id: toastId });
            }
            return;
         }

         const read = await readDrawerFile(file);
         if ('keptSource' in read) {
            await keepFile(file, read.keptSource);
            return;
         }
         const imported = await importDrawerData(read.data, {
            folderId: currentFolderId,
            drawerFolder: { name: deriveDrawerFolderName(file.name, tNotifications('Drawer.importedDrawerDefaultName')), parentFolderId: null },
         }, actions);
         if (!imported) {
            toast.error(tNotifications('Notifications.general.importFailed'));
            return;
         }
         // A map is filed by the map feature, past the store.
         if (imported.type === 'FULL_MAP') await reloadCurrentFolder();
         toastWithLeftOut(tNotifications(successKey(imported.type)), imported.leftOut, tNotifications);

      } catch (error) {
         toast.error(tNotifications(importErrorKey(error)));
         console.error("Failed to import file:", error);
      }
   }, [actions, currentFolderId, addImportedItem, keepFile, reloadCurrentFolder, tNotifications]);

   const onFiles = useCallback((files: File[]) => {
      processFile(files[0]);
   }, [processFile]);

   // Drop-only: the import button owns its own hidden input + `handleFileSelected` below.
   const { getRootProps, isDragActive } = useFileDrop({
      onFiles,
      accept: ACCEPT_DRAWER_IMPORT,
      noClick: true,
   });

   const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      processFile(file);
      formRef.current?.reset();
   };

   const handleExportDrawer = () => exportStoredDrawer(null, tNotifications);

   return { getRootProps, isDragActive, handleFileSelected, handleExportDrawer, formRef, fileInputRef };
}
