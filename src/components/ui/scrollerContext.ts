import { createContext, useContext } from 'react';

/** Live scroll state for one axis of a Scroller, recomputed on scroll and resize. */
export interface ScrollerAxisState {
   /** Scroll position as a fraction of the scrollable range: 0 at start, 1 at end. */
   progress: number;
   /** Visible fraction of the content along the axis (the thumb's proportional size), 0..1. */
   visible: number;
   /** Whether the content overflows the viewport on this axis. */
   overflow: boolean;
}

export interface ScrollerState {
   vertical: ScrollerAxisState;
   horizontal: ScrollerAxisState;
}

export const IDLE_AXIS: ScrollerAxisState = { progress: 0, visible: 1, overflow: false };
export const IDLE_SCROLLER_STATE: ScrollerState = { vertical: IDLE_AXIS, horizontal: IDLE_AXIS };

/*
 * Extension seam: the live scroll progress + thumb geometry of the nearest Scroller. An add-on mounted on the
 * scrollbar (position tooltip, minimap, scrub markers) reads this to place itself, with no call-site changes.
 * Tracking runs only when a `scrollbarSlot` is present, so the default Scroller carries no per-scroll cost.
 */
export const ScrollerContext = createContext<ScrollerState>(IDLE_SCROLLER_STATE);

export function useScrollerState(): ScrollerState {
   return useContext(ScrollerContext);
}
