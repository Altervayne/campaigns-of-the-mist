// -- Type Imports --
import type { BoardStore } from '@/lib/stores/boardStore';
import type { UndoTarget } from './elementWindowUndo';

/**
 * Undo handlers that walk one board's own command history, whichever tab is active. `resolve` is read on
 * every call, so the handlers follow the board's current store and do nothing once it is gone.
 */
export function boardUndoTarget(resolve: () => BoardStore | undefined): UndoTarget {
   const canUndo = () => resolve()?.getState().canUndo ?? false;
   const canRedo = () => resolve()?.getState().canRedo ?? false;
   return {
      canUndo,
      canRedo,
      undo: () => {
         const store = resolve();
         if (store?.getState().canUndo) void store.getState().actions.undo();
      },
      redo: () => {
         const store = resolve();
         if (store?.getState().canRedo) void store.getState().actions.redo();
      },
   };
}
