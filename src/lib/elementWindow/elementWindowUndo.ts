// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

/** The undo and redo handlers one mounted element window exposes to the global undo router. */
export interface UndoTarget {
   canUndo: () => boolean;
   canRedo: () => boolean;
   undo: () => void;
   redo: () => void;
}

/** What the active element window means for an undo or redo keystroke. */
export type ActiveWindowUndo = { kind: 'target'; target: UndoTarget } | { kind: 'consume' } | null;

/**
 * Resolves the undo owner while an element window holds focus. A window with handlers is the target; a
 * window without (view-only) consumes the keystroke so it never reaches the tab behind it. Null when no
 * window is active, leaving the normal routing in charge.
 */
export function resolveActiveWindowUndo(): ActiveWindowUndo {
   const { activeKey, undoTargets } = useElementWindowStore.getState();
   if (activeKey === null) return null;
   const target = undoTargets[activeKey];
   return target ? { kind: 'target', target } : { kind: 'consume' };
}
