// -- Component Imports --
import { BoardEmbedWindowBody } from './BoardEmbedWindowBody';
import { BoardJournalWindowBody } from './BoardJournalWindowBody';
import { BoardRollTableWindowBody } from './BoardRollTableWindowBody';

// -- Type Imports --
import type { BoardCopyAddress, BoardCopyItem } from '@/lib/elementWindow/boardCopy';
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { BoardStore } from '@/lib/stores/boardStore';

interface BoardCopyWindowBodyProps {
   address: BoardCopyAddress;
   /** The owning board's store; null once it is gone. */
   board: BoardStore | null;
   item: BoardCopyItem;
   readOnly: boolean;
   editing: boolean;
   /** The element's footprint; null for a resizable document. */
   footprint: WindowSize | null;
   actionsSlot: HTMLElement | null;
}

/** Picks the body of a board copy window by the item's kind: a card or tracker, a journal, or a roll table. */
export function BoardCopyWindowBody({ address, board, item, readOnly, editing, footprint, actionsSlot }: BoardCopyWindowBodyProps) {
   switch (item.content.kind) {
      case 'roll-table':
         return <BoardRollTableWindowBody address={address} board={board} item={item} readOnly={readOnly} editing={editing} />;
      case 'journal':
         return footprint && <BoardJournalWindowBody address={address} board={board} item={item} readOnly={readOnly} editing={editing} footprint={footprint} actionsSlot={actionsSlot} />;
      default:
         return footprint && <BoardEmbedWindowBody address={address} board={board} item={item} readOnly={readOnly} editing={editing} footprint={footprint} actionsSlot={actionsSlot} />;
   }
}
