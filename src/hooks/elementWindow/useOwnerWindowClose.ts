// -- React Imports --
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

// -- Store Imports --
import { useElementWindowStore, ownedBy } from '@/lib/stores/elementWindowStore';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';

// -- Utils Imports --
import { openElementWindow } from '@/lib/elementWindow/openElementWindow';
import { notifyOwnerWindowsClosed } from '@/lib/elementWindow/elementWindowToasts';

// -- Type Imports --
import type { ElementWindowEntry } from '@/lib/stores/elementWindowStore';
import type { WindowOwnerName } from '@/lib/elementWindow/elementWindowToasts';

interface OwnerWindowCloseOptions {
   /** The owner's tab id, which is also the owner id its windows carry. */
   tabId: string;
   /** Reads the owner's unsaved-changes flag from its store at call time. */
   readDirty: () => boolean;
   /** Reads the owner's display name for the toast at call time. */
   readOwner: () => WindowOwnerName;
}

/** Spreads onto `CloseTabDialog` (with the tab's `name`). */
export interface OwnerCloseDialogProps {
   isOpen: boolean;
   onOpenChange: (isOpen: boolean) => void;
   onConfirm: () => void;
}

/*
 * The close request of a tab that owns element windows. The owner's windows unmount first, inside
 * `flushSync`: every window body flushes its buffered edits into the owner on unmount, so the dirty check
 * that follows sees them. A clean owner then closes at once; a dirty one opens the unsaved-changes dialog.
 * One toast reports the closed windows: with Reopen when the dialog is dismissed and the tab stays, plain
 * once the tab is gone.
 */
export function useOwnerWindowClose({ tabId, readDirty, readOwner }: OwnerWindowCloseOptions) {
   const [isDialogOpen, setIsDialogOpen] = useState(false);
   // Windows closed by a request still waiting on the dialog; null once it is settled.
   const pendingRef = useRef<ElementWindowEntry[] | null>(null);

   const closeTabAndReport = (closed: ElementWindowEntry[]) => {
      const owner = readOwner();
      useTabManagerStore.getState().actions.closeTab(tabId);
      if (closed.length > 0) notifyOwnerWindowsClosed(closed.length, owner);
   };

   const reopen = (closed: ElementWindowEntry[]) => {
      if (!useTabManagerStore.getState().openTabs.some((tab) => tab.id === tabId)) return;
      for (const entry of closed) openElementWindow(entry.address, { label: entry.label, anchor: entry.anchor });
   };

   const requestClose = () => {
      const closed = flushSync(() => useElementWindowStore.getState().actions.closeWhere(ownedBy(tabId)));
      if (readDirty()) {
         pendingRef.current = closed;
         setIsDialogOpen(true);
         return;
      }
      closeTabAndReport(closed);
   };

   // Radix runs the action's own click handler before it closes the dialog, so a confirm settles the
   // pending request first and the close that follows finds nothing to cancel.
   const onConfirm = () => {
      const closed = pendingRef.current ?? [];
      pendingRef.current = null;
      closeTabAndReport(closed);
   };

   const onOpenChange = (isOpen: boolean) => {
      setIsDialogOpen(isOpen);
      if (isOpen) return;
      const closed = pendingRef.current;
      pendingRef.current = null;
      if (closed && closed.length > 0) notifyOwnerWindowsClosed(closed.length, readOwner(), () => reopen(closed));
   };

   const dialog: OwnerCloseDialogProps = { isOpen: isDialogOpen, onOpenChange, onConfirm };
   return { requestClose, dialog };
}
