// -- React Imports --
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { AppWindow } from 'lucide-react';

// -- Hook Imports --
import { useCanOpenElementWindows } from '@/hooks/elementWindow/useCanOpenElementWindows';

// -- Store Imports --
import { useActiveBoardInstance } from '@/lib/board/ActiveBoardStoreContext';

// -- Utils Imports --
import { isBoardCopyItem } from '@/lib/elementWindow/boardCopy';
import { openBoardCopyWindow } from '@/lib/elementWindow/openBoardCopyWindow';

// -- Type Imports --
import type { BoardItem } from '@/lib/types/board';

interface BoardItemWindowButtonProps {
   item: BoardItem;
   isSelected: boolean;
   /** The selection toolbar's per-kind slot; null while the item is unselected. */
   toolbarSlot: HTMLElement | null;
}

/**
 * The Open in window action of a selected board copy (card, tracker, journal, roll table), portaled into the
 * item toolbar's per-kind slot. Renders nothing for other kinds, below the window hosting gate, or while a
 * tutorial runs.
 */
export function BoardItemWindowButton({ item, isSelected, toolbarSlot }: BoardItemWindowButtonProps) {
   const { t } = useTranslation();
   const board = useActiveBoardInstance();
   const canOpen = useCanOpenElementWindows();
   if (!isSelected || !toolbarSlot || !canOpen || !board || !isBoardCopyItem(item)) return null;

   const label = t('Common.openInWindow');
   const handleClick = () => {
      const state = board.getState();
      const current = state.items[item.id];
      if (state.boardId && current && isBoardCopyItem(current)) openBoardCopyWindow(state.boardId, current, t);
   };

   return createPortal(
      <button
         type="button"
         title={label}
         aria-label={label}
         // Stops the pointer here so the click never bubbles into a canvas deselect.
         onPointerDown={(event) => event.stopPropagation()}
         onClick={handleClick}
         className="flex cursor-pointer items-center justify-center rounded p-1 text-popover-foreground hover:bg-muted"
      >
         <AppWindow className="h-4 w-4" />
      </button>,
      toolbarSlot,
   );
}
