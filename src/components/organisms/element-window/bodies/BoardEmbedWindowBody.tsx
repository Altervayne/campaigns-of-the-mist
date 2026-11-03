// -- Component Imports --
import { BoardCopyStores } from './BoardCopyStores';
import { BoardEmbedEditor } from './BoardEmbedEditor';
import { DrawerEmbedElement } from './DrawerEmbedElement';

// -- Utils Imports --
import { embedGame, getReadonlyEmbedStore } from '@/lib/board/useEmbedCharacterStore';

// -- Type Imports --
import type { BoardCopyAddress, BoardCopyItem } from '@/lib/elementWindow/boardCopy';
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { BoardStore } from '@/lib/stores/boardStore';
import type { Card, Tracker } from '@/lib/types/character';

interface BoardEmbedWindowBodyProps {
   address: BoardCopyAddress;
   board: BoardStore | null;
   /** A card or tracker copy. */
   item: BoardCopyItem;
   /** The item left the board: shown as it was, with inert mentions and no store to write to. */
   readOnly: boolean;
   /** The pencil is pressed: the element shows its edit fields. */
   editing: boolean;
   footprint: WindowSize;
   actionsSlot: HTMLElement | null;
}

/** The body of a board card or tracker window: live over the owning board, or a read-only last view. */
export function BoardEmbedWindowBody({ readOnly, ...rest }: BoardEmbedWindowBodyProps) {
   if (!readOnly) return <BoardEmbedEditor {...rest} />;

   const data = (rest.item.content.kind === 'roll-table' ? null : rest.item.content.data) as Card | Tracker | null;
   if (!data) return null;
   return (
      <BoardCopyStores board={null} character={getReadonlyEmbedStore(embedGame(data))}>
         <DrawerEmbedElement data={data} isEditing={false} footprint={rest.footprint} />
      </BoardCopyStores>
   );
}
