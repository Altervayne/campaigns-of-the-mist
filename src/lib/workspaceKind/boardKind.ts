// -- Store Registry Imports --
import { disposeBoardInstance, getActiveBoardStore, getBoardInstanceIds, getOrCreateBoardInstance, peekBoardInstance, setActiveBoardInstance } from '@/lib/board/boardStoreRegistry';

// -- Repository Imports --
import { createBoard, deleteBoard, importBoard, loadBoard } from '@/lib/board/boardRepository';
import { DEFAULT_BOARD_NAME } from '@/lib/board/boardRecords';
import { getBoardItemIdMap, getItem } from '@/lib/drawer/drawerRepository';
import { hasUnsavedWork } from '@/lib/save/hasUnsavedWork';

// -- Utils Imports --
import { boardUndoTarget } from '@/lib/elementWindow/boardUndoTarget';
import { ACCEPT_ENTITY_IMPORT } from '@/lib/utils/fileAccept';

// -- Type Imports --
import type { Board } from '@/lib/types/board';
import type { WorkspaceKind } from './workspaceKind';

const load = (id: string): Promise<void> => getOrCreateBoardInstance(id).getState().actions.hydrate(id);

/** Boards: item edits write through commands as they are made, and only the camera waits on a timer. */
export const boardKind = {
   type: 'board',
   supportedOnMobile: false,
   mobileWeight: 1,
   linkTrail: 'afterOpen',
   importAccepts: ACCEPT_ENTITY_IMPORT,
   contributions: [
      { id: 'board.save', capability: 'save', icon: 'save', label: 'WorkspacePage.SidebarMenu.saveBoardToDrawer', order: 1, section: 'file' },
      { id: 'board.saveAs', capability: 'saveAs', icon: 'saveAll', label: 'WorkspacePage.SidebarMenu.saveBoardToDrawerAs', order: 2, section: 'file' },
      { id: 'board.exportFile', capability: 'exportFile', icon: 'upload', label: 'WorkspacePage.SidebarMenu.exportBoard', order: 3, section: 'file' },
      { id: 'board.importFile', capability: 'importFile', icon: 'download', label: 'WorkspacePage.SidebarMenu.importBoard', order: 4, section: 'file' },
      { id: 'board.updateFromFile', capability: 'updateFromFile', icon: 'refresh', label: 'WorkspacePage.SidebarMenu.updateBoard', order: 5, section: 'file' },
      { id: 'board.clear', capability: 'clear', icon: 'eraser', label: 'WorkspacePage.SidebarMenu.clearBoard', order: 6, section: 'destructive' },
   ],

   create: async () => (await createBoard(DEFAULT_BOARD_NAME)).id,
   open: async (id, show) => {
      await load(id);
      show();
   },
   findStored: async (id) => {
      if (await loadBoard(id)) return { reopen: (actions) => actions.openBoardTab(id) };

      const drawerItemId = (await getBoardItemIdMap()).get(id);
      const item = drawerItemId ? await getItem(drawerItemId) : undefined;
      if (!item) return null;
      return {
         reopen: async (actions) => {
            await importBoard({ ...(item.content as Board), drawerItemId: item.id });
            await actions.openBoardTab(id);
         },
      };
   },

   hydrate: async (id) => {
      if (!(await loadBoard(id))) return false;
      await load(id);
      return true;
   },
   load,
   ensureInstance: (id) => void getOrCreateBoardInstance(id),
   isLoaded: (id) => (peekBoardInstance(id)?.getState().boardId ?? null) !== null,
   instanceIds: () => getBoardInstanceIds(),
   activate: (id) => setActiveBoardInstance(id),
   undoTarget: () => {
      const store = getActiveBoardStore();
      return store && boardUndoTarget(() => store);
   },

   readName: ({ id }) => peekBoardInstance(id)?.getState().name ?? '',
   tabLabel: (id) => {
      const state = peekBoardInstance(id)?.getState();
      return state?.boardId ? { title: state.name, game: undefined, dirty: state.hasUnsavedChanges } : null;
   },
   isDirty: (id) => hasUnsavedWork({ id, type: 'board' }),
   windowOwner: (id) => ({ kind: 'board', name: peekBoardInstance(id)?.getState().name }),

   markSaved: (id) => getOrCreateBoardInstance(id).getState().actions.setHasUnsavedChanges(false),
   flush: (id) => peekBoardInstance(id)?.getState().actions.flush() ?? Promise.resolve(true),
   dispose: (id) => disposeBoardInstance(id),
   close: async (id) => {
      disposeBoardInstance(id);
      try {
         // Issued before the call returns, so reopening the board at once writes after this delete.
         await deleteBoard(id);
      } catch (error) {
         console.error('Failed to delete closed board record:', error);
      }
   },
   discard: (id) => {
      disposeBoardInstance(id);
      return deleteBoard(id);
   },
} satisfies WorkspaceKind;
