// -- Store Imports --
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';

// -- Drawer Engine Imports --
import { drawerCommandEngine } from '@/lib/drawer/drawerCommandEngine';

// -- Element Window Imports --
import { resolveActiveWindowUndo } from '@/lib/elementWindow/elementWindowUndo';

// -- Workspace Kind Imports --
import { activeUndoTarget } from '@/lib/workspaceKind/registry';

// -- Type Imports --
import type { UndoTarget } from '@/lib/elementWindow/elementWindowUndo';

/*
 * Shared undo/redo routing for the whole app: the Ctrl/Cmd+Z / +Y shortcut and the palette both go
 * through these, so the target and precedence can't drift. Every read is fresh (nothing captured).
 *
 * Precedence: the active element window first (its own handlers, or a consumed keystroke when it is
 * view-only, so the tab behind it never moves), then the drawer when it was the last store modified AND is
 * open, else the active document, through its kind's `undoTarget`. A target acts only when it has history,
 * and one without history still owns the keystroke: undo never falls through to the next. The drawer goes
 * through its STORE ACTIONS so the surface resyncs after the revert. No active target is a no-op.
 */

/** True when the drawer owns undo/redo: it was the last store touched and it is open. */
function drawerHasFocus(): boolean {
   const { lastModifiedStore, isDrawerOpen } = useAppGeneralStateStore.getState();
   return lastModifiedStore === 'drawer' && isDrawerOpen;
}

const drawerUndoTarget: UndoTarget = {
   canUndo: () => drawerCommandEngine.canUndo(),
   canRedo: () => drawerCommandEngine.canRedo(),
   undo: () => void useDrawerStore.getState().actions.undoDrawer(),
   redo: () => void useDrawerStore.getState().actions.redoDrawer(),
};

/** The one target undo and redo go to, or `null` when nothing answers. */
function resolveUndoTarget(): UndoTarget | null {
   const windowUndo = resolveActiveWindowUndo();
   if (windowUndo) return windowUndo.kind === 'target' ? windowUndo.target : null;
   if (drawerHasFocus()) return drawerUndoTarget;
   return activeUndoTarget();
}

/** Whether the active context has an undo step available. */
export function canUndoActiveContext(): boolean {
   return resolveUndoTarget()?.canUndo() ?? false;
}

/** Whether the active context has a redo step available. */
export function canRedoActiveContext(): boolean {
   return resolveUndoTarget()?.canRedo() ?? false;
}

/** Undoes the active context, firing only when that target has history. */
export function undoActiveContext(): void {
   const target = resolveUndoTarget();
   if (target?.canUndo()) target.undo();
}

/** Redoes the active context, firing only when that target has a redo step. */
export function redoActiveContext(): void {
   const target = resolveUndoTarget();
   if (target?.canRedo()) target.redo();
}
