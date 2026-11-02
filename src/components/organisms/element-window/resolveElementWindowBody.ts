// -- React Imports --
import type { ReactNode } from 'react';

// -- Type Imports --
import type { ElementWindowEntry } from '@/lib/stores/elementWindowStore';

/** The body a window renders for its address, or null when no body is registered for the kind. */
export function resolveElementWindowBody(_entry: ElementWindowEntry): ReactNode {
   return null;
}
