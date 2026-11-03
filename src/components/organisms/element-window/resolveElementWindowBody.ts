// -- React Imports --
import { createElement } from 'react';
import type { ReactNode } from 'react';

// -- Component Imports --
import { DrawerItemWindow } from '@/components/organisms/element-window/DrawerItemWindow';

// -- Type Imports --
import type { ElementWindowShellProps } from '@/components/organisms/element-window/ElementWindowFrame';
import type { ElementWindowEntry } from '@/lib/stores/elementWindowStore';

/**
 * The window a body renders for its address, frame included, or null when no body is registered for the kind.
 * A drawer item's window reads its row first, then picks the body by item type.
 */
export function resolveElementWindowBody(entry: ElementWindowEntry, shell: ElementWindowShellProps): ReactNode {
   switch (entry.address.kind) {
      case 'drawerItem':
         return createElement(DrawerItemWindow, { windowKey: entry.key, itemId: entry.address.itemId, label: entry.label, shell });
      default:
         return null;
   }
}
