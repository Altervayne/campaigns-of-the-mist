// -- React Imports --
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// -- Other Library Imports --
import { useStore } from 'zustand';

// -- Component Imports --
import { ElementWindowCardActionsMenu } from '@/components/organisms/element-window/ElementWindowCardActionsMenu';
import { DrawerEmbedElement } from './DrawerEmbedElement';

// -- Hook Imports --
import { useDrawerItemEditStore } from '@/hooks/elementWindow/useDrawerItemEditStore';
import { useDrawerWindowUndoTarget } from '@/hooks/elementWindow/useDrawerWindowUndoTarget';

// -- Store Imports --
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';

// -- Utils Imports --
import { readEmbedItem } from '@/lib/board/useEmbedCharacterStore';

// -- Type Imports --
import type { EmbedSlot } from '@/lib/board/useEmbedCharacterStore';
import type { DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { WindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import type { Card, Character, Tracker } from '@/lib/types/character';
import type { DrawerItemContent, GeneralItemType } from '@/lib/types/drawer';

interface DrawerEmbedEditorProps {
   windowKey: string;
   type: GeneralItemType;
   slot: EmbedSlot;
   stored: DrawerItemContent;
   initial: DrawerItemContent;
   footprint: WindowSize;
   sink: DrawerItemSink;
   onCommit: (next: unknown) => void;
   onDisplayChange: (display: WindowCardDisplay) => void;
   actionsSlot: HTMLElement | null;
}

function cardOf(slot: EmbedSlot, character: Character | null): Card | undefined {
   return slot === 'cards' ? (readEmbedItem(slot, character) as Card | undefined) : undefined;
}

/*
 * One unlocked edit session of a drawer card or tracker. It renders under its own private store for both the
 * character and the board context, so nothing reaches the active tab, and every edit goes to the window's
 * sink. Locking or closing unmounts it: buffered fields flush into the store and the trailing sync flush
 * commits them. While mounted it is the window's undo target, and it reports the card's display state up so
 * the window keeps it when it locks again.
 */
export function DrawerEmbedEditor({ windowKey, type, slot, stored, initial, footprint, sink, onCommit, onDisplayChange, actionsSlot }: DrawerEmbedEditorProps) {
   const { store, flush } = useDrawerItemEditStore({ type, slot, stored, initial, onCommit });
   useDrawerWindowUndoTarget(windowKey, sink, flush);

   const liveData = useStore(store, (state) => readEmbedItem(slot, state.character)) as Card | Tracker | undefined;
   const isFlipped = useStore(store, (state) => cardOf(slot, state.character)?.isFlipped === true);
   const viewMode = useStore(store, (state) => cardOf(slot, state.character)?.viewMode ?? null);
   const expanded = useStore(store, (state) => cardOf(slot, state.character)?.expanded === true);
   // Reports only when the display state itself changes, whatever the caller's callback identity.
   const onDisplayChangeRef = useRef(onDisplayChange);
   useEffect(() => { onDisplayChangeRef.current = onDisplayChange; });
   useEffect(() => {
      onDisplayChangeRef.current({ isFlipped, viewMode, expanded });
   }, [isFlipped, viewMode, expanded]);

   if (!liveData) return null;
   return (
      <ActiveCharacterStoreContext.Provider value={store}>
         <ActiveBoardStoreContext.Provider value={null}>
            <DrawerEmbedElement data={liveData} isEditing footprint={footprint} />
            {actionsSlot && slot === 'cards' && createPortal(
               <ElementWindowCardActionsMenu card={liveData as Card} locked={false} />,
               actionsSlot,
            )}
         </ActiveBoardStoreContext.Provider>
      </ActiveCharacterStoreContext.Provider>
   );
}
