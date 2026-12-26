// -- React Imports --
import { useEffect } from 'react';

// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { findElementWindowKey } from '@/lib/elementWindow/elementWindowDom';

/**
 * Tracks which element window holds focus. A pointer-down or focus-in inside a window marks it active;
 * one anywhere else clears the mark. The package's `onDeactivate` does not cover this: an open window
 * brought back from the Drawer or the command palette is marked by the store, which the package never hears
 * about, so it would keep the mark when the user goes on working elsewhere. Capture phase, so a handler that
 * stops propagation cannot hide it.
 */
export function useElementWindowFocusTracking(enabled: boolean): void {
   useEffect(() => {
      if (!enabled) return;
      const track = (event: Event) => {
         useElementWindowStore.getState().actions.setActive(findElementWindowKey(event.target));
      };
      document.addEventListener('pointerdown', track, true);
      document.addEventListener('focusin', track, true);
      return () => {
         document.removeEventListener('pointerdown', track, true);
         document.removeEventListener('focusin', track, true);
      };
   }, [enabled]);
}
