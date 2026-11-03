// -- Store Imports --
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { BoardStore } from '@/lib/stores/boardStore';

interface BoardCopyStoresProps {
   /** The owning board's store; null when it is gone, which leaves a tapped mention inert. */
   board: BoardStore | null;
   /** The host store for the character context: the copy's private embed store, or a read-only one. */
   character: CharacterStore;
   children: ReactNode;
}

/**
 * The store contexts of a board copy window body. The board context is the owning board, so a minted
 * tracker lands beside the item on that board whichever tab is active; the character context is never the
 * active character.
 */
export function BoardCopyStores({ board, character, children }: BoardCopyStoresProps) {
   return (
      <ActiveCharacterStoreContext.Provider value={character}>
         <ActiveBoardStoreContext.Provider value={board}>{children}</ActiveBoardStoreContext.Provider>
      </ActiveCharacterStoreContext.Provider>
   );
}
