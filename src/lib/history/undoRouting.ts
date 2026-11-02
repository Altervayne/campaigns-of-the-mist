// -- Store Imports --
import { getActiveCharacterStore } from '@/lib/character/characterStoreRegistry';
import { getActiveBoardStore } from '@/lib/board/boardStoreRegistry';
import { getActivePdfStore } from '@/lib/pdf/pdfStoreRegistry';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useMapStore, activeEngineForRouting } from '@/lib/stores/mapStore';
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';

// -- Drawer Engine Imports --
import { drawerCommandEngine } from '@/lib/drawer/drawerCommandEngine';

// -- Element Window Imports --
import { resolveActiveWindowUndo } from '@/lib/elementWindow/elementWindowUndo';

/*
 * Shared undo/redo routing for the whole app: the Ctrl/Cmd+Z / +Y shortcut and the palette both go
 * through these, so the target and precedence can't drift. Every read is fresh (nothing captured).
 *
 * Precedence: the active element window first (its own handlers, or a consumed keystroke when it is
 * view-only, so the tab behind it never moves), then the drawer when it was the last store modified AND is
 * open, else the active pdf, else the active board, else the active map, else the active character (still
 * zundo-based). A pdf/map tab parks the
 * board/character, so pdf sits between the drawer (which still wins when it is the open, last-touched store)
 * and the inert board branch, and the map follows the board. Each target acts only when it has history; the
 * drawer, board, pdf, and map go through their STORE ACTIONS so the surface resyncs after the revert. A map
 * tab OWNS the context whenever one is active (early-return), even with empty history, so undo never falls
 * through to the parked character. No active target is a no-op.
 */

/** True when the drawer owns undo/redo: it was the last store touched and it is open. */
function drawerHasFocus(): boolean {
   const { lastModifiedStore, isDrawerOpen } = useAppGeneralStateStore.getState();
   return lastModifiedStore === 'drawer' && isDrawerOpen;
}

/** Whether the active context has an undo step available. */
export function canUndoActiveContext(): boolean {
   const windowUndo = resolveActiveWindowUndo();
   if (windowUndo) return windowUndo.kind === 'target' && windowUndo.target.canUndo();
   if (drawerHasFocus()) return drawerCommandEngine.canUndo();
   const pdfStore = getActivePdfStore();
   if (pdfStore) return pdfStore.getState().undoStack.length > 0;
   const boardStore = getActiveBoardStore();
   if (boardStore) return boardStore.getState().canUndo;
   if (useMapStore.getState().activeMapId !== null) return activeEngineForRouting()?.canUndo() ?? false;
   const temporal = getActiveCharacterStore()?.temporal.getState();
   return (temporal?.pastStates.length ?? 0) > 1;
}

/** Whether the active context has a redo step available. */
export function canRedoActiveContext(): boolean {
   const windowUndo = resolveActiveWindowUndo();
   if (windowUndo) return windowUndo.kind === 'target' && windowUndo.target.canRedo();
   if (drawerHasFocus()) return drawerCommandEngine.canRedo();
   const pdfStore = getActivePdfStore();
   if (pdfStore) return pdfStore.getState().redoStack.length > 0;
   const boardStore = getActiveBoardStore();
   if (boardStore) return boardStore.getState().canRedo;
   if (useMapStore.getState().activeMapId !== null) return activeEngineForRouting()?.canRedo() ?? false;
   const temporal = getActiveCharacterStore()?.temporal.getState();
   return (temporal?.futureStates.length ?? 0) > 0;
}

/** Undoes the active context (drawer / board / character), firing only when that target has history. */
export function undoActiveContext(): void {
   const windowUndo = resolveActiveWindowUndo();
   if (windowUndo) {
      if (windowUndo.kind === 'target' && windowUndo.target.canUndo()) windowUndo.target.undo();
      return;
   }
   if (drawerHasFocus()) {
      if (drawerCommandEngine.canUndo()) void useDrawerStore.getState().actions.undoDrawer();
      return;
   }
   const pdfStore = getActivePdfStore();
   if (pdfStore) {
      const pdf = pdfStore.getState();
      if (pdf.undoStack.length > 0) pdf.actions.undo();
      return;
   }
   const boardStore = getActiveBoardStore();
   if (boardStore) {
      const board = boardStore.getState();
      if (board.canUndo) void board.actions.undo();
      return;
   }
   // A map tab owns the context whenever one is active - early-return even with empty history.
   if (useMapStore.getState().activeMapId !== null) {
      if (activeEngineForRouting()?.canUndo()) void useMapStore.getState().actions.undo();
      return;
   }
   const temporal = getActiveCharacterStore()?.temporal.getState();
   if ((temporal?.pastStates.length ?? 0) > 1) temporal?.undo();
}

/** Redoes the active context (drawer / board / character), firing only when that target has a redo step. */
export function redoActiveContext(): void {
   const windowUndo = resolveActiveWindowUndo();
   if (windowUndo) {
      if (windowUndo.kind === 'target' && windowUndo.target.canRedo()) windowUndo.target.redo();
      return;
   }
   if (drawerHasFocus()) {
      if (drawerCommandEngine.canRedo()) void useDrawerStore.getState().actions.redoDrawer();
      return;
   }
   const pdfStore = getActivePdfStore();
   if (pdfStore) {
      const pdf = pdfStore.getState();
      if (pdf.redoStack.length > 0) pdf.actions.redo();
      return;
   }
   const boardStore = getActiveBoardStore();
   if (boardStore) {
      const board = boardStore.getState();
      if (board.canRedo) void board.actions.redo();
      return;
   }
   // A map tab owns the context whenever one is active - early-return even with empty history.
   if (useMapStore.getState().activeMapId !== null) {
      if (activeEngineForRouting()?.canRedo()) void useMapStore.getState().actions.redo();
      return;
   }
   const temporal = getActiveCharacterStore()?.temporal.getState();
   if ((temporal?.futureStates.length ?? 0) > 0) temporal?.redo();
}
