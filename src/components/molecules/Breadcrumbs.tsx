// -- React Imports --
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

// -- Icon Imports --
import { ChevronRight } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Component Imports --
import { Scroller } from '@/components/ui/Scroller';

/** Minimal breadcrumb entry - any object carrying an id and a display name. */
interface BreadcrumbEntry {
    id: string;
    name: string;
}

interface BreadcrumbProps {
    path: BreadcrumbEntry[];
    onNavigate: (id: string | null) => void;
}

/** Edge fade width: the mask melts the strip to transparent at a scrollable edge, cueing more path there. */
const FADE_PX = 16;

/**
 * A single-line breadcrumb that scrolls horizontally when the path outruns its width, so folder names stay
 * whole instead of truncating. The scrollable edges fade out to signal there is more path that way, and a
 * fresh path pins the view to the current (rightmost) folder. A plain mouse-wheel scrolls it sideways.
 */
export function Breadcrumb({ path, onNavigate }: BreadcrumbProps) {
   const scrollRef = useRef<HTMLDivElement>(null);
   const [canScrollLeft, setCanScrollLeft] = useState(false);
   const [canScrollRight, setCanScrollRight] = useState(false);
   const pathKey = path.map((part) => part.id).join('>');

   const syncEdges = useCallback(() => {
      const el = scrollRef.current;
      if (!el) return;
      setCanScrollLeft(el.scrollLeft > 1);
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
   }, []);

   // Track scrollability on scroll and on resize (the panel width decides whether the path overflows).
   useEffect(() => {
      const el = scrollRef.current;
      if (!el) return;
      syncEdges();
      const observer = new ResizeObserver(syncEdges);
      observer.observe(el);
      el.addEventListener('scroll', syncEdges, { passive: true });
      return () => { observer.disconnect(); el.removeEventListener('scroll', syncEdges); };
   }, [syncEdges]);

   // Translate vertical wheel to horizontal scroll (native, non-passive, so it can preventDefault) - only
   // while the strip actually overflows, so a fitting breadcrumb never swallows the page's scroll.
   useEffect(() => {
      const el = scrollRef.current;
      if (!el) return;
      const onWheel = (event: WheelEvent) => {
         if (el.scrollWidth <= el.clientWidth || event.deltaY === 0) return;
         el.scrollLeft += event.deltaY;
         event.preventDefault();
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
   }, []);

   // A new path pins the view to the current folder (rightmost) before paint, then refreshes the edges.
   useLayoutEffect(() => {
      const el = scrollRef.current;
      if (!el) return;
      el.scrollLeft = el.scrollWidth;
      syncEdges();
   }, [pathKey, syncEdges]);

   const maskLeft = canScrollLeft ? FADE_PX : 0;
   const maskRight = canScrollRight ? FADE_PX : 0;
   const maskImage = maskLeft || maskRight
      ? `linear-gradient(to right, transparent 0, black ${maskLeft}px, black calc(100% - ${maskRight}px), transparent 100%)`
      : undefined;

   // The bar is hidden - the edge fade masks (on the viewport, driven by scrollRef) are the affordance.
   return (
      <Scroller
         ref={scrollRef}
         orientation="horizontal"
         hideBar
         className="h-6 min-w-0 flex-1"
         style={maskImage ? { maskImage, WebkitMaskImage: maskImage } : undefined}
      >
         <div className="flex h-full w-max items-center text-sm text-muted-foreground">
            {path.map((part, index) => {
               const isLast = index === path.length - 1;
               return (
                  <React.Fragment key={part.id}>
                     <span
                        className={cn(
                           'shrink-0 cursor-pointer whitespace-nowrap hover:text-foreground',
                           isLast && 'font-semibold text-foreground',
                        )}
                        onClick={(e) => { e.stopPropagation(); onNavigate(part.id); }}
                        title={part.name}
                     >
                        {part.name}
                     </span>
                     {!isLast && <ChevronRight className="mx-1 h-4 w-4 shrink-0" />}
                  </React.Fragment>
               );
            })}
         </div>
      </Scroller>
   );
};
