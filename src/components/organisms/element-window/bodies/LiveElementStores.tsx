// -- Store Imports --
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { CharacterStore } from '@/lib/stores/characterStore';

/**
 * The store contexts of a live window body: the owning character's real store, and no board. Every edit,
 * dialog commit and mention mint below resolves to the owner, never to the active tab.
 */
export function LiveElementStores({ instance, children }: { instance: CharacterStore; children: ReactNode }) {
   return (
      <ActiveCharacterStoreContext.Provider value={instance}>
         <ActiveBoardStoreContext.Provider value={null}>{children}</ActiveBoardStoreContext.Provider>
      </ActiveCharacterStoreContext.Provider>
   );
}
