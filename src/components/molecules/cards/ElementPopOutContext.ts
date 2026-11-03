// -- React Imports --
import { createContext, useContext } from 'react';

// -- Hook Imports --
import { useCanOpenElementWindows } from '@/hooks/elementWindow/useCanOpenElementWindows';

// -- Type Imports --
import type { ElementWindowAnchor } from '@/lib/stores/elementWindowStore';

/*
 * The Pop out seam of a sheet element. The sheet sections provide one callback per card, tracker and journal;
 * the element's hover handle reads it and shows its Pop out button only when there is one. Surfaces without a
 * provider (mobile, board embeds, windows, previews) get no button. The context and hook live in this `.ts`
 * file so the provider component keeps its own `.tsx`.
 */

/** Opens the element's window beside `anchor`, the element's viewport rect (null for the default spot). */
export type ElementPopOut = (anchor: ElementWindowAnchor | null) => void;

export const ElementPopOutContext = createContext<ElementPopOut | null>(null);

/** The element's Pop out callback, or null when there is no provider or a window could not open now. */
export function useElementPopOut(): ElementPopOut | null {
   const popOut = useContext(ElementPopOutContext);
   const canOpen = useCanOpenElementWindows();
   return canOpen ? popOut : null;
}
