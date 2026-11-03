// -- React Imports --
import { useEffect } from 'react';

// -- Store Imports --
import { peekBoardInstance } from '@/lib/board/boardStoreRegistry';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { boardUndoTarget } from '@/lib/elementWindow/boardUndoTarget';

/**
 * Registers a board copy window as the undo target while `enabled`: undo and redo walk the owning board's
 * history, the same one its canvas uses, even while another tab is active.
 */
export function useBoardWindowUndoTarget(windowKey: string, boardId: string, enabled: boolean): void {
   useEffect(() => {
      if (!enabled) return;
      const { registerUndoTarget } = useElementWindowStore.getState().actions;
      registerUndoTarget(windowKey, boardUndoTarget(() => peekBoardInstance(boardId)));
      return () => registerUndoTarget(windowKey, null);
   }, [windowKey, boardId, enabled]);
}
