// -- React Imports --
import { createPortal } from 'react-dom';

// -- Component Imports --
import { ElementWindowCardActionsMenu } from '@/components/organisms/element-window/ElementWindowCardActionsMenu';
import { DrawerEmbedEditor } from './DrawerEmbedEditor';
import { DrawerEmbedElement } from './DrawerEmbedElement';

// -- Store Imports --
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';

// -- Utils Imports --
import { embedGame, getReadonlyEmbedStore } from '@/lib/board/useEmbedCharacterStore';
import { overlayWindowDisplayState } from '@/lib/elementWindow/windowDisplayState';

// -- Type Imports --
import type { EmbedSlot } from '@/lib/board/useEmbedCharacterStore';
import type { DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { WindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import type { Card, Tracker } from '@/lib/types/character';
import type { DrawerItemContent, GeneralItemType } from '@/lib/types/drawer';

export interface DrawerEmbedWindowBodyProps {
   windowKey: string;
   type: GeneralItemType;
   slot: EmbedSlot;
   /** The freshest known content: the last value sent to the sink until the stored row catches up. */
   content: DrawerItemContent;
   /** Unlocked and editing the saved item. */
   editing: boolean;
   display: WindowCardDisplay;
   onDisplayChange: (display: WindowCardDisplay) => void;
   footprint: WindowSize;
   sink: DrawerItemSink;
   onCommit: (next: unknown) => void;
   /** The title-row slot the More actions menu portals into. */
   actionsSlot: HTMLElement | null;
}

/**
 * The body of a drawer card or tracker window. Locked, it is view-only: the element renders under the shared
 * read-only host store, nothing is synced, and flip, view mode and expand change only the window's own
 * display state. Unlocked, a {@link DrawerEmbedEditor} edits the saved item in place. Both modes override the
 * character and board contexts, so a window never reaches the active tab.
 */
export function DrawerEmbedWindowBody(props: DrawerEmbedWindowBodyProps) {
   const { windowKey, type, slot, content, editing, display, onDisplayChange, footprint, sink, onCommit, actionsSlot } = props;
   const shown = overlayWindowDisplayState(type, content, display);

   if (editing) {
      return (
         <DrawerEmbedEditor
            windowKey={windowKey}
            type={type}
            slot={slot}
            stored={content}
            initial={shown}
            footprint={footprint}
            sink={sink}
            onCommit={onCommit}
            onDisplayChange={onDisplayChange}
            actionsSlot={actionsSlot}
         />
      );
   }

   const data = shown as Card | Tracker;
   return (
      <ActiveCharacterStoreContext.Provider value={getReadonlyEmbedStore(embedGame(data))}>
         <ActiveBoardStoreContext.Provider value={null}>
            <DrawerEmbedElement data={data} isEditing={false} footprint={footprint} />
            {actionsSlot && slot === 'cards' && createPortal(
               <ElementWindowCardActionsMenu
                  card={data as Card}
                  locked
                  onDisplayChange={(patch) => onDisplayChange({ ...display, ...patch })}
               />,
               actionsSlot,
            )}
         </ActiveBoardStoreContext.Provider>
      </ActiveCharacterStoreContext.Provider>
   );
}
