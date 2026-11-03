// -- Component Imports --
import { DrawerEmbedWindowBody } from './DrawerEmbedWindowBody';
import { DrawerJournalWindowBody } from './DrawerJournalWindowBody';
import { DrawerRollTableWindowBody } from './DrawerRollTableWindowBody';

// -- Utils Imports --
import { drawerEmbedSlot } from '@/lib/elementWindow/drawerEmbedKind';

// -- Type Imports --
import type { DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { WindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import type { Journal } from '@/lib/types/board';
import type { DrawerItemContent, GeneralItemType } from '@/lib/types/drawer';
import type { RollTableContent } from '@/lib/rolltable/types';

interface DrawerItemWindowBodyProps {
   windowKey: string;
   type: GeneralItemType;
   /** The freshest known content: the last value sent to the sink until the stored row catches up. */
   content: DrawerItemContent;
   editing: boolean;
   display: WindowCardDisplay;
   onDisplayChange: (display: WindowCardDisplay) => void;
   /** The element's footprint; null for a resizable document. */
   footprint: WindowSize | null;
   sink: DrawerItemSink;
   onCommit: (next: unknown) => void;
   actionsSlot: HTMLElement | null;
}

/** Picks the body of a drawer item window by item type: a card or tracker, a journal, a roll table, or none. */
export function DrawerItemWindowBody({ windowKey, type, content, editing, display, onDisplayChange, footprint, sink, onCommit, actionsSlot }: DrawerItemWindowBodyProps) {
   const slot = drawerEmbedSlot(type);
   if (slot && footprint) {
      return (
         <DrawerEmbedWindowBody
            windowKey={windowKey}
            type={type}
            slot={slot}
            content={content}
            editing={editing}
            display={display}
            onDisplayChange={onDisplayChange}
            footprint={footprint}
            sink={sink}
            onCommit={onCommit}
            actionsSlot={actionsSlot}
         />
      );
   }
   if (type === 'JOURNAL' && footprint) {
      return (
         <DrawerJournalWindowBody
            windowKey={windowKey}
            journal={content as Journal}
            editing={editing}
            footprint={footprint}
            sink={sink}
            onCommit={onCommit}
            actionsSlot={actionsSlot}
         />
      );
   }
   if (type === 'ROLL_TABLE') {
      return <DrawerRollTableWindowBody windowKey={windowKey} table={content as RollTableContent} editing={editing} sink={sink} onCommit={onCommit} />;
   }
   return null;
}
