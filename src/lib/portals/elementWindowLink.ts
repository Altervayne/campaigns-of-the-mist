// -- Repository Imports --
import { getItem } from '@/lib/drawer/drawerRepository';

// -- Store Imports --
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

// -- Utils Imports --
import { hasDrawerItemCapability } from '@/lib/drawer/drawerItemCapabilities';
import { canHostElementWindowsNow } from '@/lib/elementWindow/elementWindowGate';
import { openElementWindow } from '@/lib/elementWindow/openElementWindow';

// -- Portals Imports --
import { revealDrawerItem } from './revealDrawerItem';

// -- Type Imports --
import type { LinkActivationOrigin } from './linkTarget';
import type { RevealDrawerItemDeps } from './revealDrawerItem';

/*
 * The element-window side of a tab-host element link. `shouldOpenLinkInWindow` is the gate a surface asks before
 * resolving (the same conditions `openElementWindow` enforces, read outside React); `openLinkedElementWindow`
 * is the injected dep that opens the window, falling back to the drawer reveal when the item type cannot be
 * hosted or the window could not open.
 */

/** Whether an element link activated with `origin` opens a window: no Alt modifier, no tutorial, and a viewport that can host windows. */
export function shouldOpenLinkInWindow(origin?: LinkActivationOrigin): boolean {
   if (origin?.altKey) return false;
   return useTutorialStore.getState().activeTutorialId === null && canHostElementWindowsNow();
}

/** Opens the drawer item in an element window beside `anchor`, else reveals it in the drawer. A deleted item calls `onMissing`. */
export async function openLinkedElementWindow(
   drawerItemId: string,
   anchor: LinkActivationOrigin['anchor'],
   deps: RevealDrawerItemDeps,
): Promise<void> {
   const item = await getItem(drawerItemId);
   if (!item) {
      deps.onMissing();
      return;
   }
   if (hasDrawerItemCapability(item.type, 'OPEN_IN_WINDOW') && openElementWindow({ kind: 'drawerItem', itemId: item.id }, { label: item.name, anchor })) return;
   await revealDrawerItem(drawerItemId, deps);
}
