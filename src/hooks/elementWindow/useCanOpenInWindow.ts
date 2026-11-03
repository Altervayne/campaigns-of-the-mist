// -- Hook Imports --
import { useCanOpenElementWindows } from '@/hooks/elementWindow/useCanOpenElementWindows';

// -- Utils Imports --
import { hasDrawerItemCapability } from '@/lib/drawer/drawerItemCapabilities';

// -- Type Imports --
import type { GeneralItemType } from '@/lib/types/drawer';

/**
 * Whether "Open in window" belongs in a menu for this item type right now: the type is hostable, the viewport
 * can host windows, and no tutorial runs.
 */
export function useCanOpenInWindow(type: GeneralItemType | undefined): boolean {
   const canOpen = useCanOpenElementWindows();
   return canOpen && hasDrawerItemCapability(type, 'OPEN_IN_WINDOW');
}
