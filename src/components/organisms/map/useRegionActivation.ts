// -- React Imports --
import { useCallback, useEffect, useRef } from 'react';

// -- Type Imports --
import type { MapRegion } from '@/lib/types/map';

/*
 * Region click disambiguation: a single click OPENS the detail window, a double click ENTERS the child map
 * directly. The single-click action is deferred briefly and cancelled when a second click arrives, so a
 * double-click never also fires the open. Shared by the region shape (SVG) and its chrome (HTML) so both
 * behave identically; one timer is enough since only one click sequence runs at a time.
 */

/** Below the double-click window: a lone click older than this counts as a single (open). */
const SINGLE_CLICK_DELAY_MS = 220;

export function useRegionActivation(
   onOpen: (region: MapRegion) => void,
   onEnter: (region: MapRegion) => void,
): (region: MapRegion) => { onClick: () => void; onDoubleClick: () => void } {
   const timer = useRef<number | null>(null);
   useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

   return useCallback(
      (region) => ({
         onClick: () => {
            if (timer.current !== null) window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => {
               timer.current = null;
               onOpen(region);
            }, SINGLE_CLICK_DELAY_MS);
         },
         onDoubleClick: () => {
            if (timer.current !== null) {
               window.clearTimeout(timer.current);
               timer.current = null;
            }
            onEnter(region);
         },
      }),
      [onOpen, onEnter],
   );
}
