// -- React Imports --
import { useCallback, useSyncExternalStore } from 'react';

// -- Store Imports --
import { useActiveBoardInstance } from '@/lib/board/ActiveBoardStoreContext';

// -- Utils Imports --
import { soleBoardCopy } from '@/lib/elementWindow/boardCopy';

const noop = () => {};

/** Whether the active board has exactly one selected item that can open in a window. */
export function useBoardSelectionHasWindow(): boolean {
   const board = useActiveBoardInstance();
   const subscribe = useCallback((onChange: () => void) => board?.subscribe(onChange) ?? noop, [board]);
   return useSyncExternalStore(subscribe, () => {
      if (!board) return false;
      const { items, selectedIds } = board.getState();
      return soleBoardCopy(items, selectedIds) !== null;
   });
}
