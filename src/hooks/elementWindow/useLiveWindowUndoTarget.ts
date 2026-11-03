// -- React Imports --
import { useEffect } from 'react';

// -- Store Imports --
import { peekInstance } from '@/lib/character/characterStoreRegistry';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { characterUndoTarget } from '@/lib/elementWindow/characterUndoTarget';

/**
 * Registers a live window as the undo target while `enabled`: undo and redo walk the owning character's
 * history, the same one its sheet uses, even while another tab is active.
 */
export function useLiveWindowUndoTarget(windowKey: string, characterId: string, enabled: boolean): void {
   useEffect(() => {
      if (!enabled) return;
      const { registerUndoTarget } = useElementWindowStore.getState().actions;
      registerUndoTarget(windowKey, characterUndoTarget(() => peekInstance(characterId)));
      return () => registerUndoTarget(windowKey, null);
   }, [windowKey, characterId, enabled]);
}
