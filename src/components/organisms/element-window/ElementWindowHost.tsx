// -- Component Imports --
import { ElementWindow } from '@/components/organisms/element-window/ElementWindow';

// -- Hook Imports --
import { useCanHostElementWindows } from '@/hooks/elementWindow/useCanHostElementWindows';
import { useElementWindowEscape } from '@/hooks/elementWindow/useElementWindowEscape';
import { useElementWindowFocusTracking } from '@/hooks/elementWindow/useElementWindowFocusTracking';

// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

/**
 * Mounts the open element windows at the app shell. Below the hosting gate it draws nothing but keeps the
 * set, so widening the viewport brings the windows back. Each window's z-index follows its stack position.
 * Windows are keyed by their open order, which is unique and survives a rebind to another address, so a
 * re-addressed window stays mounted where the user left it.
 */
export function ElementWindowHost() {
   const canHost = useCanHostElementWindows();
   const windows = useElementWindowStore((state) => state.windows);

   useElementWindowFocusTracking(canHost);
   useElementWindowEscape(canHost);

   if (!canHost) return null;
   return (
      <>
         {windows.map((entry, index) => (
            <ElementWindow key={entry.openedAt} entry={entry} index={index} />
         ))}
      </>
   );
}
