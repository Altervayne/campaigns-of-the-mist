// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { exportToFile, generateExportFilename } from '@/lib/utils/export-import';
import { importErrorKey } from '@/lib/utils/importCompatibility';
import { harmonizeData } from '@/lib/harmonization';
import { getActiveBoardStore } from '@/lib/board/boardStoreRegistry';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { collectBoardEmbeddedEntities } from '@/lib/board/collectBoardEmbeddedEntities';
import { prepareImportedBoard } from '@/lib/board/importBoardReferencedCharacters';
import { collectExportedTags } from '@/lib/tags/tagPortability';
import { openPickedFile, readUpdateFile } from './sidebarFiles';

// -- Store and Hook Imports --
import { useTabManagerActions } from '@/lib/character/tabManagerStore';
import { useDrawerActions } from '@/lib/stores/drawerStore';

// -- Type Imports --
import type { Board } from '@/lib/types/board';
import type { ConfirmDialog } from '@/components/organisms/sidebar/SidebarUpdateDialogs';
import type { FileOpeners } from './sidebarFiles';

/** The file commands of a board: export, import, and update in place. */
export function useBoardFileIO() {
   const { t } = useTranslation();
   const { openBoardTab } = useTabManagerActions();
   const { reloadCurrentFolder } = useDrawerActions();
   // Parsed and waiting for the confirm. It keeps the file's id until then.
   const [pending, setPending] = useState<Board | null>(null);

   const exportFile = async () => {
      const store = getActiveBoardStore();
      if (!store) return;
      const { boardId, drawerItemId } = store.getState();
      if (!boardId) return;
      try {
         // Serialize from the repo (items persist optimistically); the generic export
         // embeds any board image / card-copy art via collectFromBoard.
         const aggregate = await loadBoard(boardId);
         if (!aggregate) return;
         // Embed the full data of every character AND note the board's tiles reference, so those live
         // references survive on another machine (their portraits / covers / inline images ride the assets map).
         const embedded = await collectBoardEmbeddedEntities(aggregate);
         // A saved board's tags live on its drawer item; carry them when the board is linked (re-applied on a
         // drawer import). An unsaved board has no drawer item, so there is nothing to collect.
         const tags = drawerItemId ? await collectExportedTags([{ entityType: 'drawerItem', entityId: drawerItemId }]) : undefined;
         await exportToFile(aggregate, 'FULL_BOARD', 'NEUTRAL', generateExportFilename('NEUTRAL', 'FULL_BOARD', aggregate.name), embedded, tags);
         toast.success(t('Notifications.board.exported'));
      } catch {
         toast.error(t('Notifications.general.exportError'));
      }
   };

   const openers: FileOpeners = {
      FULL_BOARD: async ({ content, fileType, embedded }) => {
         const board = harmonizeData(content, fileType) as Board;
         // Rehydrate the board's referenced characters (link existing / recreate absent, ids kept),
         // re-id for a fresh independent copy, then rewire the elements to the local characters.
         const prepared = await prepareImportedBoard(board, embedded, t('Drawer.importedFromBoardFolder', { board: board.name }));
         await importBoard(prepared);
         // The import may have written an "Imported from {board}" folder straight to the DB;
         // re-read the current view so it shows without an app reload (a no-op on a pure link).
         await reloadCurrentFolder();
         // Opened as an unlinked tab (no drawer item yet), so any file `tags` re-apply through the
         // drawer import path, not here.
         await openBoardTab(prepared.id);
         toast.success(t('Notifications.board.imported'));
      },
   };
   const importFile = (file: File) => openPickedFile(file, openers, t);

   const updateFromFile = (file: File) => readUpdateFile(file, {
      fileType: 'FULL_BOARD',
      hasTarget: () => !!getActiveBoardStore()?.getState().boardId,
      stash: ({ content, fileType }) => setPending(harmonizeData(content, fileType) as Board),
   }, t);

   const confirmUpdate = async () => {
      const store = getActiveBoardStore();
      const boardId = store?.getState().boardId;
      if (!pending || !store || !boardId) { setPending(null); return; }
      // Keep this board's id + drawer link; replace its rows wholesale from the file (the file's item
      // ids are a consistent set). hydrate reloads clean, so mark dirty after.
      const updated: Board = { ...pending, id: boardId, drawerItemId: store.getState().drawerItemId ?? undefined };
      try {
         await importBoard(updated);
         await store.getState().actions.hydrate(boardId);
         store.getState().actions.setHasUnsavedChanges(true);
         toast.success(t('Notifications.board.updated'));
      } catch (error) {
         console.error('Failed to update board from file:', error);
         toast.error(t(importErrorKey(error)));
      }
      setPending(null);
   };

   const updateDialog: ConfirmDialog = {
      id: 'board.updateFromFile',
      isOpen: pending !== null,
      title: 'WorkspacePage.SidebarMenu.updateBoardConfirmTitle',
      description: 'WorkspacePage.SidebarMenu.updateBoardConfirmDescription',
      confirmLabel: 'WorkspacePage.SidebarMenu.updateConfirmButton',
      onConfirm: () => void confirmUpdate(),
      onClose: () => setPending(null),
   };

   return { openers, exportFile, importFile, updateFromFile, updateDialog };
}
