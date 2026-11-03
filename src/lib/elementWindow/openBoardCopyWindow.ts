// -- Utils Imports --
import { boardCopyName } from './boardCopy';
import { openElementWindow } from './openElementWindow';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { BoardCopyItem } from './boardCopy';

/** The viewport rect of a board item's box, or null when it is not mounted. */
function boardItemAnchorRect(itemId: string): DOMRect | null {
   for (const element of document.querySelectorAll<HTMLElement>('[data-board-item-id]')) {
      if (element.dataset.boardItemId === itemId) return element.getBoundingClientRect();
   }
   return null;
}

/** Opens (or focuses) the window of a board copy, beside the item's box. Returns whether a window is open. */
export function openBoardCopyWindow(boardId: string, item: BoardCopyItem, t: TFunction): boolean {
   return openElementWindow(
      { kind: 'boardItem', boardId, itemId: item.id },
      { label: boardCopyName(item, t), anchor: boardItemAnchorRect(item.id) },
   );
}
