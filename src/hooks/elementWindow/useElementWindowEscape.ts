// -- React Imports --
import { useEffect } from 'react';

// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { findElementWindowKey } from '@/lib/elementWindow/elementWindowDom';

/**
 * Escape closes the one window containing the event target. With `escapeCloses` the package would also close
 * the last-used window on an Escape pressed outside every window, so windows opt out and the host routes it. Bubble phase on purpose: an open
 * Radix layer handles Escape in capture and marks it prevented, so a popover or dialog closes first and the
 * window stays. Containment is by DOM, so a layer portaled out of the window never reaches this branch.
 * Board and map windows keep the package's own document listener, added after this one (the host mounts with
 * the shell), so `stopImmediatePropagation` keeps an Escape meant for an element window from closing them.
 */
export function useElementWindowEscape(enabled: boolean): void {
   useEffect(() => {
      if (!enabled) return;
      const onKeyDown = (event: KeyboardEvent) => {
         if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
         const key = findElementWindowKey(event.target);
         if (!key) return;
         useElementWindowStore.getState().actions.close(key);
         event.preventDefault();
         event.stopImmediatePropagation();
      };
      document.addEventListener('keydown', onKeyDown);
      return () => document.removeEventListener('keydown', onKeyDown);
   }, [enabled]);
}
