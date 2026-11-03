// -- Utils Imports --
import { boardItemDisplayName } from '@/lib/board/boardItemDisplay';
import { liveElementItemType, liveElementName } from './liveElement';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { ElementAddress } from './elementAddress';
import type { LiveElement } from './liveElement';
import type { BoardItem, BoardItemContent, CardBoardContent, JournalBoardContent, RollTableBoardContent, TrackerBoardContent } from '@/lib/types/board';
import type { GeneralItemType } from '@/lib/types/drawer';

/*
 * A board copy is a card, tracker, journal or roll table that lives inside a board item, shown in a window
 * bound to that item. These helpers recognize one, name it and type it without touching any store.
 */

/** The address of a copy on a board. */
export type BoardCopyAddress = Extract<ElementAddress, { kind: 'boardItem' }>;

/** A card or tracker that carries its own data; a reference mirrors a drawer item and has no window. */
type EmbedCopyContent = Extract<CardBoardContent | TrackerBoardContent, { mode: 'copy' }>;

/** The content kinds an element window can show. */
export type BoardCopyContent = EmbedCopyContent | JournalBoardContent | RollTableBoardContent;

export type BoardCopyItem = BoardItem & { content: BoardCopyContent };

export function isBoardCopyContent(content: BoardItemContent): content is BoardCopyContent {
   switch (content.kind) {
      case 'card':
      case 'tracker':
         return content.mode === 'copy';
      case 'journal':
      case 'roll-table':
         return true;
      default:
         return false;
   }
}

export function isBoardCopyItem(item: BoardItem): item is BoardCopyItem {
   return isBoardCopyContent(item.content);
}

/** The drawer item type the copy would save as. */
export function boardCopyItemType(content: BoardCopyContent): GeneralItemType {
   return content.kind === 'roll-table' ? 'ROLL_TABLE' : liveElementItemType(content.data as LiveElement);
}

/** The copy's display name: its own title, else the board's name for the kind. */
export function boardCopyName(item: BoardCopyItem, t: TFunction): string {
   const { content } = item;
   if (content.kind === 'roll-table') return content.title.trim() || boardItemDisplayName(item, t);
   return liveElementName(content.data as LiveElement, t);
}

/** The aggregate a drawer item of the copy's type stores: the inner data, or the table without its kind tag. */
export function boardCopySaveContent(content: BoardCopyContent): unknown {
   if (content.kind === 'roll-table') {
      const { kind: _kind, ...table } = content;
      return table;
   }
   return content.data;
}

/** The one copy a selection holds, or null when it is empty, plural or not a copy. */
export function soleBoardCopy(items: Record<string, BoardItem>, selectedIds: ReadonlySet<string>): BoardCopyItem | null {
   if (selectedIds.size !== 1) return null;
   const item = items[selectedIds.values().next().value as string];
   return item && isBoardCopyItem(item) ? item : null;
}
