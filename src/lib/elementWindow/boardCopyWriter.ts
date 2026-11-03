// -- Store Imports --
import { peekBoardInstance } from '@/lib/board/boardStoreRegistry';

// -- Utils Imports --
import { isBoardCopyItem } from './boardCopy';

// -- Type Imports --
import type { BoardCopyAddress, BoardCopyItem } from './boardCopy';
import type { BoardStore } from '@/lib/stores/boardStore';
import type { BoardItemContent } from '@/lib/types/board';

/*
 * The writes a board copy window makes. The board is looked up again on every call and never created, so a
 * write from a window whose board tab closed, or whose item was deleted, is dropped instead of reaching
 * another board or bringing the item back.
 */

interface CopyTarget {
   store: BoardStore;
   item: BoardCopyItem;
}

function resolveCopy(address: BoardCopyAddress): CopyTarget | null {
   const store = peekBoardInstance(address.boardId);
   const item = store?.getState().items[address.itemId];
   return store && item && isBoardCopyItem(item) ? { store, item } : null;
}

/** The copy as the board holds it now, or null once the board or the item is gone. */
export function readBoardCopy(address: BoardCopyAddress): BoardCopyItem | null {
   return resolveCopy(address)?.item ?? null;
}

/**
 * Replaces the copy's content as one undoable board command. Returns whether a write was made. A command that
 * fails while persisting (the board was discarded in the meantime) is recorded in the store's `error` state, so
 * the rejection is not rethrown.
 */
export function writeBoardCopyContent(address: BoardCopyAddress, content: BoardItemContent): boolean {
   const target = resolveCopy(address);
   if (!target || content.kind !== target.item.content.kind) return false;
   target.store.getState().actions.updateItemContent(address.itemId, content).catch(() => {});
   return true;
}

/**
 * Replaces the inner card, tracker or journal of the copy, keeping its wrapper (mode, source link). A value
 * equal to the stored one is not a command, so a late flush that repeats a commit adds no undo step.
 */
export function writeBoardCopyData(address: BoardCopyAddress, data: unknown): boolean {
   const target = resolveCopy(address);
   const content = target?.item.content;
   if (!target || !content || content.kind === 'roll-table') return false;
   if (JSON.stringify(content.data) === JSON.stringify(data)) return false;
   target.store.getState().actions.updateItemContent(address.itemId, { ...content, data } as BoardItemContent).catch(() => {});
   return true;
}

/** Stores a settled roll through the board's non-undoable cache path. */
export function cacheBoardCopyContent(address: BoardCopyAddress, content: BoardItemContent): boolean {
   const target = resolveCopy(address);
   if (!target || content.kind !== target.item.content.kind) return false;
   void target.store.getState().actions.cacheReferenceLastKnown(address.itemId, content);
   return true;
}
