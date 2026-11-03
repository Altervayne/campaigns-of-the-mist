// -- React Imports --
import { createElement } from 'react';
import type { ReactNode } from 'react';

// -- Component Imports --
import { BoardCopyWindow } from '@/components/organisms/element-window/BoardCopyWindow';
import { DrawerItemWindow } from '@/components/organisms/element-window/DrawerItemWindow';
import { LiveElementWindow } from '@/components/organisms/element-window/LiveElementWindow';

// -- Type Imports --
import type { ElementWindowShellProps } from '@/components/organisms/element-window/ElementWindowFrame';
import type { ElementWindowEntry } from '@/lib/stores/elementWindowStore';

/**
 * The window a body renders for its address, frame included, or null when no body is registered for the kind.
 * A drawer item's window reads its row first, then picks the body by item type; a character's card, tracker
 * or journal binds to that character's store, and a board's copy binds to that board's store.
 */
export function resolveElementWindowBody(entry: ElementWindowEntry, shell: ElementWindowShellProps): ReactNode {
   switch (entry.address.kind) {
      case 'drawerItem':
         return createElement(DrawerItemWindow, { windowKey: entry.key, itemId: entry.address.itemId, label: entry.label, handoff: entry.handoff ?? null, shell });
      case 'characterCard':
      case 'characterTracker':
      case 'characterJournal':
         return createElement(LiveElementWindow, { windowKey: entry.key, address: entry.address, label: entry.label, shell });
      case 'boardItem':
         return createElement(BoardCopyWindow, { windowKey: entry.key, address: entry.address, label: entry.label, shell });
      default:
         return null;
   }
}
