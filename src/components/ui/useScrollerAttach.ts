import { useEffect, useMemo } from 'react';
import type { RefObject } from 'react';
import { useOverlayScrollbars } from 'overlayscrollbars-react';
import type { PartialOptions } from 'overlayscrollbars';
import 'overlayscrollbars/overlayscrollbars.css';
import './Scroller.css';

export type ScrollerOrientation = 'vertical' | 'horizontal' | 'both';
export type ScrollerType = 'auto' | 'always' | 'scroll' | 'hover';

/** Maps the public scroll props to overlayscrollbars options. Shared by <Scroller> and useScrollerAttach. */
export function osOptions(orientation: ScrollerOrientation, type: ScrollerType, hideBar: boolean, paper = false): PartialOptions {
   return {
      scrollbars: {
         // `paper` swaps the token bar for a `currentColor` one that reads on colored card/note paper.
         theme: paper ? 'os-theme-cotm-paper' : 'os-theme-cotm',
         autoHide: type === 'always' ? 'never' : type === 'scroll' ? 'scroll' : 'leave',
         visibility: hideBar ? 'hidden' : 'auto',
      },
      overflow: {
         x: orientation === 'vertical' ? 'hidden' : 'scroll',
         y: orientation === 'horizontal' ? 'hidden' : 'scroll',
      },
   };
}

export interface UseScrollerAttachOptions {
   orientation?: ScrollerOrientation;
   type?: ScrollerType;
   hideBar?: boolean;
   paper?: boolean;
}

/*
 * Attaches the themed overlay bar directly to an element that owns its scroll - a textarea, an editor - which
 * <Scroller> can't wrap (the element scrolls itself, there's no viewport to interpose). Initializes
 * overlayscrollbars on the ref'd element with the same option mapping as <Scroller>, re-applies on option
 * change, and destroys on unmount. The ref may point at nothing (an unmounted branch); init is a no-op then.
 */
export function useScrollerAttach<T extends HTMLElement>(
   ref: RefObject<T | null>,
   { orientation = 'vertical', type = 'hover', hideBar = false, paper = false }: UseScrollerAttachOptions = {},
): void {
   const options = useMemo(() => osOptions(orientation, type, hideBar, paper), [orientation, type, hideBar, paper]);
   const [initialize, getInstance] = useOverlayScrollbars({ options });

   useEffect(() => {
      const el = ref.current;
      if (!el) return;
      initialize({ target: el });
      return () => getInstance()?.destroy();
   }, [ref, initialize, getInstance]);
}
