// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

// -- Utils Imports --
import { canHostElementWindowsNow } from '@/lib/elementWindow/elementWindowGate';
import { notifyWindowCapClosed } from '@/lib/elementWindow/elementWindowToasts';

// -- Type Imports --
import type { ElementAddress } from '@/lib/elementWindow/elementAddress';
import type { OpenElementWindowOptions } from '@/lib/stores/elementWindowStore';

/**
 * The one entry every surface uses to open an element window. A no-op while a tutorial runs (demo backends
 * are zero-write and the host has no demo routing) and below the hosting gate. An address that already has a
 * window is focused and flashed instead. Opening past the cap closes the oldest unfocused window and raises a
 * toast that reopens it. Returns whether a window is now open for the address.
 */
export function openElementWindow(address: ElementAddress, options: OpenElementWindowOptions): boolean {
   if (useTutorialStore.getState().activeTutorialId !== null) return false;
   if (!canHostElementWindowsNow()) return false;

   const { evicted } = useElementWindowStore.getState().actions.open(address, options);
   if (evicted) {
      notifyWindowCapClosed(evicted.label, options.label, () => {
         openElementWindow(evicted.address, { label: evicted.label, anchor: evicted.anchor });
      });
   }
   return true;
}
