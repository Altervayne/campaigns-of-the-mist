// -- React Imports --
import { useState } from 'react';

// -- Component Imports --
import { BoardFloatingWindow } from '@/components/organisms/board/windows/BoardFloatingWindow';
import { resolveElementWindowBody } from '@/components/organisms/element-window/resolveElementWindowBody';

// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { elementWindowClassFor, openElementWindowOrigins } from '@/lib/elementWindow/elementWindowDom';
import { ELEMENT_WINDOW_Z_BASE, placeElementWindow } from '@/lib/elementWindow/elementWindowPlacement';

// -- Type Imports --
import type { ElementWindowEntry } from '@/lib/stores/elementWindowStore';

/** Size of a window whose kind has no body of its own. */
const DEFAULT_WINDOW_SIZE = { width: 320, height: 420 } as const;

/**
 * One element window: positions itself once from its anchor and the windows already open, then mirrors the
 * store's focus, flash and close state onto the shared floating-window adapter. Escape is routed by the host,
 * not the package.
 */
export function ElementWindow({ entry, index }: { entry: ElementWindowEntry; index: number }) {
   const isActive = useElementWindowStore((state) => state.activeKey === entry.key);
   const flash = useElementWindowStore((state) => state.flashNonces[entry.key]);
   const focus = useElementWindowStore((state) => state.actions.focus);
   const close = useElementWindowStore((state) => state.actions.close);

   // Seeded at mount only, before this window is in the DOM: it then follows the user's drag.
   const [initialScreen] = useState(() =>
      placeElementWindow(entry.anchor, DEFAULT_WINDOW_SIZE, openElementWindowOrigins(), {
         width: window.innerWidth,
         height: window.innerHeight,
      }),
   );

   return (
      <BoardFloatingWindow
         initialScreen={initialScreen}
         bounds="viewport"
         width={DEFAULT_WINDOW_SIZE.width}
         fixedSize={DEFAULT_WINDOW_SIZE}
         title={entry.label}
         className={elementWindowClassFor(entry.key)}
         focusState={isActive ? 'front' : 'back'}
         flash={flash}
         escapeCloses={false}
         zIndex={ELEMENT_WINDOW_Z_BASE + index}
         onFocus={() => focus(entry.key)}
         onClose={() => close(entry.key)}
      >
         {resolveElementWindowBody(entry)}
      </BoardFloatingWindow>
   );
}
