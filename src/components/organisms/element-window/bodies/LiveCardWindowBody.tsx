// -- React Imports --
import { createPortal } from 'react-dom';

// -- Component Imports --
import { ElementWindowCardActionsMenu } from '@/components/organisms/element-window/ElementWindowCardActionsMenu';
import { WindowCardEditDialogs } from '@/components/organisms/element-window/WindowCardEditDialogs';
import { DrawerEmbedElement } from './DrawerEmbedElement';
import { LiveElementStores } from './LiveElementStores';

// -- Hook Imports --
import { useSheetMentionCreate } from '@/hooks/character-sheet/useSheetMentionCreate';
import { useWindowCardEditDialogs } from '@/hooks/elementWindow/useWindowCardEditDialogs';

// -- Store Imports --
import { useCharacterStore } from '@/lib/stores/characterStore';

// -- Type Imports --
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { Card } from '@/lib/types/character';

interface LiveCardWindowBodyProps {
   /** The owning character's store, or a read-only host store for a removed card. */
   instance: CharacterStore;
   card: Card;
   /** A removed card: shown as it was, with no menu and inert mentions. */
   readOnly: boolean;
   /** The pencil is pressed: the card shows its edit fields, like the sheet in edit mode. */
   editing: boolean;
   footprint: WindowSize;
   /** The title-row slot the More actions menu portals into. */
   actionsSlot: HTMLElement | null;
}

/**
 * The body of a live card window: the sheet's own card, rendered in board-embed mode over the owning
 * character's store, so every edit, flip and view change is the sheet's. A tapped mention creates or raises
 * on the owner, and Edit details opens the dialogs over the window.
 */
export function LiveCardWindowBody({ instance, ...rest }: LiveCardWindowBodyProps) {
   return (
      <LiveElementStores instance={instance}>
         <LiveCard {...rest} />
      </LiveElementStores>
   );
}

/** Rendered under the owner's store, so the mention and dialog hooks resolve to it. */
function LiveCard({ card, readOnly, editing, footprint, actionsSlot }: Omit<LiveCardWindowBodyProps, 'instance'>) {
   const handleMentionClick = useSheetMentionCreate();
   const dialogs = useWindowCardEditDialogs();
   const game = useCharacterStore((state) => state.character?.game);

   return (
      <>
         <DrawerEmbedElement data={card} isEditing={editing && !readOnly} footprint={footprint} onMentionClick={readOnly ? undefined : handleMentionClick} />
         {!readOnly && actionsSlot && createPortal(
            <ElementWindowCardActionsMenu card={card} locked={false} editDetails={{ onOpen: () => dialogs.open(card), disabled: !editing }} />,
            actionsSlot,
         )}
         {!readOnly && game && <WindowCardEditDialogs dialogs={dialogs} game={game} />}
      </>
   );
}
