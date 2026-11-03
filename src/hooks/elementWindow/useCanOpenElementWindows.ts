// -- Hook Imports --
import { useCanHostElementWindows } from '@/hooks/elementWindow/useCanHostElementWindows';

// -- Store Imports --
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

/**
 * Whether opening an element window would do anything right now: the viewport can host windows and no
 * tutorial runs. Mirrors the no-op conditions of `openElementWindow`, so an entry point gated on it never
 * shows when clicking it would do nothing.
 */
export function useCanOpenElementWindows(): boolean {
   const canHost = useCanHostElementWindows();
   const tutorialIdle = useTutorialStore((state) => state.activeTutorialId === null);
   return canHost && tutorialIdle;
}
