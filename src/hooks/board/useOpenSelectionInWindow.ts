// -- React Imports --
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

// -- Utils Imports --
import { soleBoardCopy } from '@/lib/elementWindow/boardCopy';
import { openBoardCopyWindow } from '@/lib/elementWindow/openBoardCopyWindow';

// -- Type Imports --
import type { BoardStore } from '@/lib/stores/boardStore';

/**
 * Opens the selected board copy in its window. Reads the live selection when it runs, and does nothing
 * unless exactly one window-capable copy is selected.
 */
export function useOpenSelectionInWindow(store: BoardStore): () => void {
   const { t } = useTranslation();
   return useCallback(() => {
      const { boardId, items, selectedIds } = store.getState();
      const item = soleBoardCopy(items, selectedIds);
      if (boardId && item) openBoardCopyWindow(boardId, item, t);
   }, [store, t]);
}
