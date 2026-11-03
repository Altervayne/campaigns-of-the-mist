// -- Type Imports --
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { UndoTarget } from './elementWindowUndo';

/**
 * Undo handlers that walk one character's own history, whichever tab is active. `resolve` is read on every
 * call, so the handlers follow the character's current store and do nothing once it is gone. The first
 * snapshot is the load itself and is never undone, the same rule the sheet's own undo follows.
 */
export function characterUndoTarget(resolve: () => CharacterStore | undefined): UndoTarget {
   const temporal = () => resolve()?.temporal.getState();
   const canUndo = () => (temporal()?.pastStates.length ?? 0) > 1;
   const canRedo = () => (temporal()?.futureStates.length ?? 0) > 0;
   return {
      canUndo,
      canRedo,
      undo: () => {
         if (canUndo()) temporal()?.undo();
      },
      redo: () => {
         if (canRedo()) temporal()?.redo();
      },
   };
}
