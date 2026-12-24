// -- React Imports --
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { RollTableItem } from '@/components/organisms/board/items/RollTableItem';
import { BoardCopyStores } from './BoardCopyStores';
import { ElementWindowEmptyState } from './ElementWindowEmptyState';

// -- Utils Imports --
import { getReadonlyEmbedStore } from '@/lib/board/useEmbedCharacterStore';
import { cacheBoardCopyContent, writeBoardCopyContent } from '@/lib/elementWindow/boardCopyWriter';

// -- Type Imports --
import type { BoardCopyAddress, BoardCopyItem } from '@/lib/elementWindow/boardCopy';
import type { BoardStore } from '@/lib/stores/boardStore';
import type { BoardItemContent, RollTableBoardContent } from '@/lib/types/board';

interface BoardRollTableWindowBodyProps {
   address: BoardCopyAddress;
   board: BoardStore | null;
   /** A roll table item. */
   item: BoardCopyItem;
   /** The item left the board: the table still rolls, but nothing is written. */
   readOnly: boolean;
   /** The pencil is pressed: title and entries are editable. */
   editing: boolean;
}

/** The roll results a removed table keeps in the window only. */
type LocalRoll = Pick<RollTableBoardContent, 'lastRoll' | 'history'>;

const noop = () => {};

/**
 * The body of a board roll table window: the board roll table body over the owning board. Entry, title and
 * layout edits are board commands on the item; a settled roll goes through the board's non-undoable cache,
 * exactly as a roll on the board does. A removed table keeps its rolls in the window. A tapped mention mints
 * beside the item on its own board.
 */
export function BoardRollTableWindowBody({ address, board, item, readOnly, editing }: BoardRollTableWindowBodyProps) {
   const { t } = useTranslation();
   const stored = item.content as RollTableBoardContent;
   const [localRoll, setLocalRoll] = useState<LocalRoll | null>(null);

   // Stable between renders: the body re-syncs its edit draft whenever this reference changes.
   const content = useMemo<RollTableBoardContent>(
      () => (readOnly && localRoll ? { ...stored, ...localRoll } : stored),
      [stored, readOnly, localRoll],
   );

   const handleContentChange = useCallback((next: BoardItemContent) => {
      if (!readOnly) writeBoardCopyContent(address, next);
   }, [address, readOnly]);
   const handleRollSettled = useCallback((_id: string, next: BoardItemContent) => {
      if (next.kind !== 'roll-table') return;
      if (readOnly) setLocalRoll({ lastRoll: next.lastRoll, history: next.history });
      else cacheBoardCopyContent(address, next);
   }, [address, readOnly]);

   return (
      <BoardCopyStores board={readOnly ? null : board} character={getReadonlyEmbedStore('NEUTRAL')}>
         <div className="relative flex w-full flex-col overflow-hidden rounded-md border border-border">
            <RollTableItem
               item={item}
               content={content}
               isSelected
               isEditing={editing && !readOnly}
               onContentChange={handleContentChange}
               onCacheLastKnown={handleRollSettled}
               onRequestSelect={noop}
               onMentionClick={readOnly ? noop : undefined}
            />
            {stored.entries.length === 0 && !editing && <ElementWindowEmptyState label={t('ElementWindow.empty.rollTable')} />}
         </div>
      </BoardCopyStores>
   );
}
