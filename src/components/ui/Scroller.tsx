import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentPropsWithoutRef, ReactNode, UIEvent } from 'react';
import { useOverlayScrollbars } from 'overlayscrollbars-react';
import type { PartialOptions } from 'overlayscrollbars';
import 'overlayscrollbars/overlayscrollbars.css';
import './Scroller.css';

import { cn } from '@/lib/utils';
import { IDLE_SCROLLER_STATE, ScrollerContext } from './scrollerContext';
import type { ScrollerAxisState, ScrollerState } from './scrollerContext';

/*
 * The one scroll container. Wraps overlayscrollbars so every scrollable region ships a themed, token-driven
 * overlay bar instead of the OS bar, while keeping NATIVE scrolling (touch momentum, wheel, keyboard, dnd-kit
 * auto-scroll all keep working). The forwarded ref lands on the VIEWPORT - the real scroll node - so call sites
 * keep reading `scrollTop` / `scrollIntoView` / attaching a ResizeObserver as before, and `...rest` (`data-*`,
 * `aria-*`, `role`, `onScroll`, `style`) lands on the viewport too so `getBoundingClientRect` / `.closest()`
 * lookups resolve against the scroll node.
 *
 * Structure: a host div (gets `className`, the sized box) holding the viewport div (gets `viewportClassName`,
 * the scroll node) holding the children. overlayscrollbars is initialized against the host with the viewport
 * as a user-provided element; it does not wrap the children, so inner flex/grid on the viewport's child works.
 *
 * Sizing: give the host (`className`) a bounded height - a flex-resolved height (`flex-1 min-h-0` as a flex
 * child) or a definite `max-h-*` / `h-*`.
 */

type ScrollerOrientation = 'vertical' | 'horizontal' | 'both';
type ScrollerType = 'auto' | 'always' | 'scroll' | 'hover';

export interface ScrollerProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
   /** Classes for the host (the sized box). Put max-height / flex sizing here. */
   className?: string;
   /** Classes for the viewport (padding, background). The viewport is `h-full w-full`. */
   viewportClassName?: string;
   /** Which scrollbar(s) to render. */
   orientation?: ScrollerOrientation;
   /** Overlay reveal behaviour. `hover` (default) reveals the bar while the pointer is over the area or on scroll. */
   type?: ScrollerType;
   /** Scroll but render no visible bar (strip-style scrollers). */
   hideBar?: boolean;
   /** Extension seam: content rendered over the scroll area, positioned from ScrollerContext (position tooltip, markers). */
   scrollbarSlot?: ReactNode;
   children?: ReactNode;
}

/** Reads one axis' progress + thumb size + overflow off the live viewport. */
function readAxis(el: HTMLElement, axis: 'vertical' | 'horizontal'): ScrollerAxisState {
   const content = axis === 'vertical' ? el.scrollHeight : el.scrollWidth;
   const client = axis === 'vertical' ? el.clientHeight : el.clientWidth;
   const pos = axis === 'vertical' ? el.scrollTop : el.scrollLeft;
   const max = content - client;
   const overflow = max > 1;
   const progress = overflow ? Math.min(Math.max(pos / max, 0), 1) : 0;
   const visible = content > 0 ? Math.min(client / content, 1) : 1;
   return { progress, visible, overflow };
}

/** Maps the public props to overlayscrollbars options. */
function osOptions(orientation: ScrollerOrientation, type: ScrollerType, hideBar: boolean): PartialOptions {
   return {
      scrollbars: {
         theme: 'os-theme-cotm',
         autoHide: type === 'always' ? 'never' : type === 'scroll' ? 'scroll' : 'leave',
         visibility: hideBar ? 'hidden' : 'auto',
      },
      overflow: {
         x: orientation === 'vertical' ? 'hidden' : 'scroll',
         y: orientation === 'horizontal' ? 'hidden' : 'scroll',
      },
   };
}

export const Scroller = forwardRef<HTMLDivElement, ScrollerProps>(function Scroller(
   { className, viewportClassName, orientation = 'vertical', type = 'hover', hideBar = false, scrollbarSlot, children, onScroll, ...rest },
   ref,
) {
   const hostRef = useRef<HTMLDivElement | null>(null);
   const viewportRef = useRef<HTMLDivElement | null>(null);
   const setViewportRef = useCallback(
      (node: HTMLDivElement | null) => {
         viewportRef.current = node;
         if (typeof ref === 'function') ref(node);
         else if (ref) ref.current = node;
      },
      [ref],
   );

   const options = useMemo(() => osOptions(orientation, type, hideBar), [orientation, type, hideBar]);
   const [initialize, getInstance] = useOverlayScrollbars({ options });

   useEffect(() => {
      const host = hostRef.current;
      const viewport = viewportRef.current;
      if (!host || !viewport) return;
      initialize({ target: host, elements: { viewport } });
      return () => getInstance()?.destroy();
   }, [initialize, getInstance]);

   // Progress tracking costs a re-render per scroll frame, so it runs only when an add-on needs it.
   const tracksProgress = scrollbarSlot != null;

   const [state, setState] = useState<ScrollerState>(IDLE_SCROLLER_STATE);
   const frame = useRef<number>(0);

   const measure = useCallback(() => {
      const el = viewportRef.current;
      if (!el) return;
      setState({ vertical: readAxis(el, 'vertical'), horizontal: readAxis(el, 'horizontal') });
   }, []);

   const scheduleMeasure = useCallback(() => {
      if (!tracksProgress) return;
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(measure);
   }, [tracksProgress, measure]);

   useEffect(() => {
      if (!tracksProgress) return;
      const el = viewportRef.current;
      if (!el) return;
      measure();
      const observer = new ResizeObserver(scheduleMeasure);
      observer.observe(el);
      return () => {
         observer.disconnect();
         cancelAnimationFrame(frame.current);
      };
   }, [tracksProgress, measure, scheduleMeasure]);

   const handleScroll = useCallback(
      (event: UIEvent<HTMLDivElement>) => {
         scheduleMeasure();
         onScroll?.(event);
      },
      [scheduleMeasure, onScroll],
   );

   // `viewportClassName` (padding / bg) rides a content wrapper, NOT the viewport: overlayscrollbars owns the
   // viewport's box model and zeroes its padding (padding is its own concern via the padding element). The
   // wrapper keeps padding in the scrollable content (so bottom padding scrolls, right padding clears the bar)
   // and `min-h-full` lets a `bg-*` fill a short pane.
   return (
      <ScrollerContext.Provider value={state}>
         <div ref={hostRef} className={cn('relative overflow-hidden', className)}>
            <div ref={setViewportRef} data-scroller-viewport onScroll={handleScroll} className="h-full w-full rounded-[inherit]" {...rest}>
               <div className={cn('min-h-full', viewportClassName)}>
                  {children}
               </div>
            </div>
            {scrollbarSlot}
         </div>
      </ScrollerContext.Provider>
   );
});
