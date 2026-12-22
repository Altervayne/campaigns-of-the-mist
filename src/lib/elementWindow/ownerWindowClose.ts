// -- React Imports --
import { flushSync } from 'react-dom';

// -- Store Imports --
import { ownedBy, useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { openElementWindow } from '@/lib/elementWindow/openElementWindow';

// -- Type Imports --
import type { ElementWindowEntry } from '@/lib/stores/elementWindowStore';

/*
 * The windows of a character or board whose tab is asked to close. They unmount before the unsaved-work check,
 * so the edits they buffer reach the owner and count. Until the request settles they wait here, to be reported
 * once: with Reopen when the tab stays, plainly once it is gone.
 */

/** Windows closed by a request that has not settled, by owner id. */
const waiting = new Map<string, ElementWindowEntry[]>();

/** Closes the windows `ownerId` owns at once, inside `flushSync` so their buffered edits land in the owner. */
export function closeWindowsBeforeCheck(ownerId: string): void {
   const isOwned = ownedBy(ownerId);
   const { windows, actions } = useElementWindowStore.getState();
   if (!windows.some(isOwned)) return;
   const closed = flushSync(() => actions.closeWhere(isOwned));
   // A second request can arrive while the first is still checking, and must not drop its windows.
   waiting.set(ownerId, [...(waiting.get(ownerId) ?? []), ...closed]);
}

/** Settles a request: returns the windows it closed and forgets them. */
export function takeClosedWindows(ownerId: string): ElementWindowEntry[] {
   const closed = waiting.get(ownerId) ?? [];
   waiting.delete(ownerId);
   return closed;
}

export function reopenWindows(closed: ElementWindowEntry[]): void {
   for (const entry of closed) openElementWindow(entry.address, { label: entry.label, anchor: entry.anchor });
}
