// -- Hook Imports --
import { useCanHostElementWindows } from '@/hooks/elementWindow/useCanHostElementWindows';

// -- Store Imports --
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

// -- Utils Imports --
import { hasDrawerItemCapability } from '@/lib/drawer/drawerItemCapabilities';

// -- Type Imports --
import type { GeneralItemType } from '@/lib/types/drawer';

/**
 * Whether "Open in window" belongs in a menu for this item type right now: the type is hostable, the viewport
 * can host windows, and no tutorial runs. Mirrors the no-op conditions of `openElementWindow`, so the entry
 * never shows when clicking it would do nothing.
 */
export function useCanOpenInWindow(type: GeneralItemType | undefined): boolean {
   const canHost = useCanHostElementWindows();
   const tutorialIdle = useTutorialStore((state) => state.activeTutorialId === null);
   return canHost && tutorialIdle && hasDrawerItemCapability(type, 'OPEN_IN_WINDOW');
}
