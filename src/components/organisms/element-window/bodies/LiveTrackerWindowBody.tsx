// -- Component Imports --
import { DrawerEmbedElement } from './DrawerEmbedElement';
import { LiveElementStores } from './LiveElementStores';

// -- Type Imports --
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { Tracker } from '@/lib/types/character';

interface LiveTrackerWindowBodyProps {
   /** The owning character's store. */
   instance: CharacterStore;
   tracker: Tracker;
   /** The pencil is pressed: the tracker shows its edit fields, like the sheet in edit mode. */
   editing: boolean;
   footprint: WindowSize;
}

/**
 * The body of a live tracker window: the sheet's own tracker in board-embed mode over the owning character's
 * store, themed by that character's game. Tier clicks and edits are the sheet's.
 */
export function LiveTrackerWindowBody({ instance, tracker, editing, footprint }: LiveTrackerWindowBodyProps) {
   return (
      <LiveElementStores instance={instance}>
         <DrawerEmbedElement data={tracker} isEditing={editing} footprint={footprint} />
      </LiveElementStores>
   );
}
