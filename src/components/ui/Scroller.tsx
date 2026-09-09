import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentPropsWithoutRef, ReactNode, UIEvent } from 'react';
import * as ScrollAreaPrimitive from '@radix-ui/react-scroll-area';

import { cn } from '@/lib/utils';
import { IDLE_SCROLLER_STATE, ScrollerContext } from './scrollerContext';
import type { ScrollerAxisState, ScrollerState } from './scrollerContext';

/*
 * The one scroll container. Wraps Radix ScrollArea so every scrollable region ships a themed, token-driven
 * overlay scrollbar instead of the OS bar. The forwarded ref lands on the VIEWPORT - the real scroll node -
 * so call sites keep reading `scrollTop` / `scrollIntoView` / attaching a ResizeObserver as before.
 *
 * Inner flex/grid layout belongs on a child wrapper, NOT on `viewportClassName`: Radix wraps the viewport's
 * children in its own `display:table` content node (load-bearing for thumb geometry), so a flex set on the
 * viewport would only see that one wrapper. `viewportClassName` is for padding / background / sizing.
 *
 * Sizing: give the Root (`className`) a bounded height - a flex-resolved height (`flex-1 min-h-0` as a flex
 * child) or a definite `max-h-*` / `h-*`. A percentage `h-full` only bounds when every ancestor up to a
 * definite height is itself bounded, so prefer the flex or definite form in flex layouts.
 */

type ScrollerOrientation = 'vertical' | 'horizontal' | 'both';

export interface ScrollerProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
   /** Classes for the Radix Root (the sized box). Put max-height / flex sizing here. */
   className?: string;
   /** Classes for the Viewport (padding, background). The Viewport is `h-full w-full`. */
   viewportClassName?: string;
   /** Which scrollbar(s) to render. `both` also renders the corner. */
   orientation?: ScrollerOrientation;
   /** Radix overlay behaviour. `hover` (default) reveals the bar on hover/scroll - overlay, no layout width. */
   type?: 'auto' | 'always' | 'scroll' | 'hover';
   /** Scroll but render no visible bar (strip-style scrollers). Native and custom bars both hidden. */
   hideBar?: boolean;
   /** Extension seam: content rendered inside the Scrollbar, above the Thumb (position tooltip, markers). */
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

export const Scroller = forwardRef<HTMLDivElement, ScrollerProps>(function Scroller(
   { className, viewportClassName, orientation = 'vertical', type = 'hover', hideBar = false, scrollbarSlot, children, onScroll, ...rest },
   ref,
) {
   const showVertical = !hideBar && (orientation === 'vertical' || orientation === 'both');
   const showHorizontal = !hideBar && (orientation === 'horizontal' || orientation === 'both');

   // Progress tracking costs a re-render per scroll frame, so it runs only when an add-on needs it.
   const tracksProgress = scrollbarSlot != null;

   const viewportRef = useRef<HTMLDivElement | null>(null);
   const setViewportRef = useCallback(
      (node: HTMLDivElement | null) => {
         viewportRef.current = node;
         if (typeof ref === 'function') ref(node);
         else if (ref) ref.current = node;
      },
      [ref],
   );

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

   return (
      <ScrollerContext.Provider value={state}>
         <ScrollAreaPrimitive.Root type={type} className={cn('relative overflow-hidden', className)}>
            <ScrollAreaPrimitive.Viewport
               ref={setViewportRef}
               onScroll={handleScroll}
               className={cn('h-full w-full rounded-[inherit]', viewportClassName)}
               {...rest}
            >
               {children}
            </ScrollAreaPrimitive.Viewport>

            {showVertical && <ScrollerBar orientation="vertical" slot={scrollbarSlot} />}
            {showHorizontal && <ScrollerBar orientation="horizontal" slot={scrollbarSlot} />}
            {showVertical && showHorizontal && <ScrollAreaPrimitive.Corner />}
         </ScrollAreaPrimitive.Root>
      </ScrollerContext.Provider>
   );
});

interface ScrollerBarProps {
   orientation: 'vertical' | 'horizontal';
   slot?: ReactNode;
}

/** The themed overlay bar: thin track, pill thumb on `bg-border` that strengthens on hover. */
function ScrollerBar({ orientation, slot }: ScrollerBarProps) {
   return (
      <ScrollAreaPrimitive.Scrollbar
         orientation={orientation}
         className={cn(
            'group z-10 flex touch-none select-none p-0.5',
            'motion-safe:transition-[width,height,opacity] motion-safe:duration-150',
            // Flex axis is CROSS to the scroll axis: the Thumb's `flex-1` must fill the bar's thickness
            // (width for a vertical bar, height for a horizontal one) while Radix sizes it along the scroll
            // axis from the content ratio. A vertical bar is therefore a row, a horizontal bar a column.
            orientation === 'vertical' && 'h-full w-2 flex-row hover:w-2.5',
            orientation === 'horizontal' && 'h-1.5 w-full flex-col hover:h-2',
         )}
      >
         {/* `before` gives the thin thumb a comfortable pointer/touch hit area without growing its look. */}
         <ScrollAreaPrimitive.Thumb
            className={cn(
               'relative flex-1 rounded-full bg-border',
               'before:absolute before:left-1/2 before:top-1/2 before:size-full before:min-h-6 before:min-w-6 before:-translate-x-1/2 before:-translate-y-1/2',
               'motion-safe:transition-colors group-hover:bg-muted-foreground/40',
            )}
         />
         {slot}
      </ScrollAreaPrimitive.Scrollbar>
   );
}
