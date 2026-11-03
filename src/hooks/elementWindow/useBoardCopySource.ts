// -- React Imports --
import { useCallback, useState, useSyncExternalStore } from 'react';

// -- Store Imports --
import { peekBoardInstance } from '@/lib/board/boardStoreRegistry';

// -- Utils Imports --
import { isBoardCopyItem } from '@/lib/elementWindow/boardCopy';

// -- Type Imports --
import type { BoardCopyAddress, BoardCopyItem } from '@/lib/elementWindow/boardCopy';
import type { BoardState, BoardStore } from '@/lib/stores/boardStore';

export interface BoardCopySource {
   /** The owning board's store, re-read from the registry on every render; undefined once it is gone. */
   board: BoardStore | undefined;
   /** The item as the board holds it, or its last content once it was removed. */
   item: BoardCopyItem | null;
   /** The item is no longer on the board (or the board is gone). */
   tombstoned: boolean;
   /** The board's name, or its last known name once the board is gone. */
   boardName: string;
}

const noop = () => {};

/** Subscribes to one slice of a board store that may be missing; `select` must return stable values. */
function useBoardSlice<T>(board: BoardStore | undefined, select: (state: BoardState) => T, missing: T): T {
   const subscribe = useCallback((onChange: () => void) => board?.subscribe(onChange) ?? noop, [board]);
   return useSyncExternalStore(subscribe, () => (board ? select(board.getState()) : missing));
}

/**
 * Binds a board copy window to its item in the owning board's real store. The store is peeked, never
 * created, so a window never brings a closed board back. Once the item leaves the board the window keeps
 * showing its last content, read-only; it turns live again if the item comes back (an undo on the board).
 */
export function useBoardCopySource(address: BoardCopyAddress): BoardCopySource {
   const board = peekBoardInstance(address.boardId);
   const stored = useBoardSlice(board, (state) => state.items[address.itemId] ?? null, null);
   const current = stored && isBoardCopyItem(stored) ? stored : null;
   const name = useBoardSlice(board, (state) => state.name, '');

   const [lastSeen, setLastSeen] = useState<BoardCopyItem | null>(current);
   if (current && current !== lastSeen) setLastSeen(current);
   const [lastName, setLastName] = useState(name);
   if (name && name !== lastName) setLastName(name);

   return { board, item: current ?? lastSeen, tombstoned: current === null, boardName: name || lastName };
}
