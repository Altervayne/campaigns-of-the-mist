// -- React Imports --
import { useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { JournalItem } from '@/components/organisms/board/items/JournalItem';
import { ElementWindowJournalActions } from '@/components/organisms/element-window/ElementWindowJournalActions';
import { BoardCopyStores } from './BoardCopyStores';
import { ElementWindowEmptyState } from './ElementWindowEmptyState';

// -- Utils Imports --
import { migrateJournalContent } from '@/lib/board/journalContent';
import { getReadonlyEmbedStore } from '@/lib/board/useEmbedCharacterStore';
import { writeBoardCopyContent } from '@/lib/elementWindow/boardCopyWriter';

// -- Type Imports --
import type { BoardCopyAddress, BoardCopyItem } from '@/lib/elementWindow/boardCopy';
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { BoardStore } from '@/lib/stores/boardStore';
import type { BoardItemContent, JournalBoardContent } from '@/lib/types/board';

interface BoardJournalWindowBodyProps {
   address: BoardCopyAddress;
   board: BoardStore | null;
   /** A journal copy. */
   item: BoardCopyItem;
   /** The item left the board: it pages and reads, writes nothing, and its mentions are inert. */
   readOnly: boolean;
   /** The pencil is pressed: pages are editable and the page actions show in More actions. */
   editing: boolean;
   footprint: WindowSize;
   /** The title-row slot the page actions menu portals into. */
   actionsSlot: HTMLElement | null;
}

const noop = () => {};

/**
 * The body of a board journal window: the board journal body over the owning board. Page edits are board
 * commands on the item, found again on each commit, so a flush after the item or its board is gone is
 * dropped. A tapped mention mints beside the item on its own board.
 */
export function BoardJournalWindowBody({ address, board, item, readOnly, editing: editingProp, footprint, actionsSlot }: BoardJournalWindowBodyProps) {
   const { t } = useTranslation();
   const [controlsSlot, setControlsSlot] = useState<HTMLElement | null>(null);
   const editing = editingProp && !readOnly;
   const content = item.content as JournalBoardContent;

   const handleContentChange = useCallback((next: BoardItemContent) => {
      if (!readOnly) writeBoardCopyContent(address, next);
   }, [address, readOnly]);
   const hasNoText = useMemo(() => migrateJournalContent(content.data).pages.every((page) => !page.text.trim()), [content.data]);

   return (
      <BoardCopyStores board={readOnly ? null : board} character={getReadonlyEmbedStore('NEUTRAL')}>
         <div
            className="relative shrink-0 overflow-hidden rounded-lg border-2 border-card-border bg-paper-background text-paper-foreground"
            style={{ width: footprint.width, height: footprint.height }}
         >
            <JournalItem
               item={item}
               content={content}
               isSelected={editing}
               isEditing={editing}
               toolbarSlot={controlsSlot}
               sideSlot={null}
               toolbarControlClassName="size-7"
               bookmarkMode="popover"
               onMentionClick={readOnly ? noop : undefined}
               onContentChange={handleContentChange}
               onRequestSelect={noop}
            />
            {hasNoText && !editing && <ElementWindowEmptyState label={t('ElementWindow.empty.journal')} />}
         </div>
         {editing && actionsSlot && createPortal(<ElementWindowJournalActions onSlot={setControlsSlot} />, actionsSlot)}
      </BoardCopyStores>
   );
}
