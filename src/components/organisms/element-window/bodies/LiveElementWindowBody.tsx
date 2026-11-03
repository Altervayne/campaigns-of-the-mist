// -- Component Imports --
import { LiveCardWindowBody } from './LiveCardWindowBody';
import { LiveJournalWindowBody } from './LiveJournalWindowBody';
import { LiveTrackerWindowBody } from './LiveTrackerWindowBody';

// -- Utils Imports --
import { isLiveJournal, isLiveTracker } from '@/lib/elementWindow/liveElement';

// -- Type Imports --
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { LiveElement } from '@/lib/elementWindow/liveElement';
import type { CharacterStore } from '@/lib/stores/characterStore';

interface LiveElementWindowBodyProps {
   characterId: string;
   /** The owning character's store, or a read-only host store for a removed element. */
   instance: CharacterStore;
   element: LiveElement;
   readOnly: boolean;
   editing: boolean;
   footprint: WindowSize;
   actionsSlot: HTMLElement | null;
}

/** Picks the body of a live window by element: a card, a tracker, or a journal. */
export function LiveElementWindowBody({ characterId, instance, element, readOnly, editing, footprint, actionsSlot }: LiveElementWindowBodyProps) {
   const isEditing = editing && !readOnly;
   if (isLiveJournal(element)) {
      return (
         <LiveJournalWindowBody
            characterId={characterId}
            instance={instance}
            journal={element}
            readOnly={readOnly}
            editing={isEditing}
            footprint={footprint}
            actionsSlot={actionsSlot}
         />
      );
   }
   if (isLiveTracker(element)) {
      return <LiveTrackerWindowBody instance={instance} tracker={element} editing={isEditing} footprint={footprint} />;
   }
   return <LiveCardWindowBody instance={instance} card={element} readOnly={readOnly} editing={isEditing} footprint={footprint} actionsSlot={actionsSlot} />;
}
