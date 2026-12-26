// -- React Imports --
import { useState } from 'react';

// -- Component Imports --
import { BoardFloatingWindow } from '@/components/organisms/board/windows/BoardFloatingWindow';
import { resolveElementWindowBody } from '@/components/organisms/element-window/resolveElementWindowBody';

// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { elementWindowRootProps, openElementWindowOrigins } from '@/lib/elementWindow/elementWindowDom';
import { ELEMENT_WINDOW_Z_BASE, placeElementWindow } from '@/lib/elementWindow/elementWindowPlacement';
import { elementWindowOpeningSize } from '@/lib/elementWindow/elementWindowSize';

// -- Type Imports --
import type { ElementWindowShellProps } from '@/components/organisms/element-window/ElementWindowFrame';
import type { ElementWindowEntry } from '@/lib/stores/elementWindowStore';

/**
 * One element window: positions itself once from its anchor and the windows already open, then mirrors the
 * store's focus, flash and close state onto the body resolved for its address, which renders the frame. Escape
 * closes it only when pressed inside it. A kind with no body yet gets a bare window, so it can still close.
 */
export function ElementWindow({ entry, index }: { entry: ElementWindowEntry; index: number }) {
   const isActive = useElementWindowStore((state) => state.activeKey === entry.key);
   const flash = useElementWindowStore((state) => state.flashNonces[entry.key]);
   const focus = useElementWindowStore((state) => state.actions.focus);
   const close = useElementWindowStore((state) => state.actions.close);

   // Seeded at mount only, before this window is in the DOM: it then follows the user's drag.
   const [opening] = useState(() => {
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const size = elementWindowOpeningSize(entry.address, viewport);
      return { size, screen: placeElementWindow(entry.anchor, size, openElementWindowOrigins(), viewport) };
   });

   const shell: ElementWindowShellProps = {
      // A body that mounts fresh after a rebind starts where the window was, not where it first opened.
      initialScreen: entry.handoff?.rect ?? opening.screen,
      rootProps: elementWindowRootProps(entry.key),
      focusState: isActive ? 'front' : 'back',
      flash,
      escapeCloses: 'inside',
      zIndex: ELEMENT_WINDOW_Z_BASE + index,
      onFocus: () => focus(entry.key),
      onClose: () => close(entry.key),
   };

   return resolveElementWindowBody(entry, shell) ?? (
      <BoardFloatingWindow {...shell} bounds="viewport" width={opening.size.width} fixedSize={opening.size} title={entry.label}>
         {null}
      </BoardFloatingWindow>
   );
}
