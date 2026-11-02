// -- Hook Imports --
import { useAdaptive } from '@/hooks/useAdaptive';

// -- Utils Imports --
import { canHostElementWindows } from '@/lib/elementWindow/elementWindowGate';

/** Whether element windows can render now; below the gate the host keeps its set but draws nothing. */
export function useCanHostElementWindows(): boolean {
   const { base, width } = useAdaptive();
   return canHostElementWindows(base, width);
}
