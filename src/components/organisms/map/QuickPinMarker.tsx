// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

// -- Component Imports --
import { QuickPinShape } from './QuickPinShape';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapQuickPin, QuickPinType } from '@/lib/types/map';

/*
 * A quick-pin stamp in screen space, CENTERED on its projected world point. Sized in screen px - constant by
 * default, or scaled with the camera zoom via `chromeScale` (size only; the anchor stays put). Its shape/icon/colour come from the tree-local legend `type`, so
 * restyling the type re-skins every stamp at once. Drag repositions it (optimistic); a hover reveals the
 * type label (a stamp has no detail window of its own). Selecting it raises the shared selection toolbar, which
 * carries delete and promote-to-POI. A dimmed stamp (filtered out in the legend) fades and goes inert.
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

/** Constant on-screen stamp size. */
const STAMP_SIZE = 26;

interface QuickPinMarkerProps {
   pin: MapQuickPin;
   type: QuickPinType;
   viewport: Viewport;
   /** When false (a creation tool is armed), the stamp is inert. */
   interactive: boolean;
   /** Whether this stamp is the current selection (a ring-coloured halo). */
   selected: boolean;
   /** When true (its legend type is filtered out), the stamp fades and stops responding. */
   dimmed: boolean;
   /** On-screen size factor (1 = constant size); scales the stamp about its center, anchor unchanged. */
   chromeScale: number;
   onSelect: (id: string) => void;
   onMove: (id: string, x: number, y: number) => void;
}

export function QuickPinMarker({ pin, type, viewport, interactive, selected, dimmed, chromeScale, onSelect, onMove }: QuickPinMarkerProps) {
   const dragRef = useRef<{ startX: number; startY: number; moved: boolean } | null>(null);

   const screenX = viewport.x + pin.x * viewport.zoom;
   const screenY = viewport.y + pin.y * viewport.zoom;
   const live = interactive && !dimmed;

   const handlePointerDown = (event: ReactPointerEvent) => {
      if (!live || event.button !== 0) return;
      event.stopPropagation(); // never start a map pan from a stamp
      dragRef.current = { startX: event.clientX, startY: event.clientY, moved: false };
      const onMoveEvent = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         onMove(pin.id, pin.x + (moveEvent.clientX - drag.startX) / viewport.zoom, pin.y + (moveEvent.clientY - drag.startY) / viewport.zoom);
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMoveEvent);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         // A click (no drag) selects the stamp, raising the selection toolbar.
         if (drag && !drag.moved) onSelect(pin.id);
      };
      window.addEventListener('pointermove', onMoveEvent);
      window.addEventListener('pointerup', onUp);
   };

   return (
      <div
         // z-[25] rides above the z-20 path/measurement layers (a point marker sits over the routes) but below the screen chrome (z-30) and windows.
         className={cn('group absolute z-[25]', live ? 'cursor-pointer' : 'pointer-events-none', dimmed && 'opacity-30')}
         // Scale about the center so the stamp grows/shrinks while its world anchor stays put.
         style={{ left: screenX, top: screenY, transform: `translate(-50%, -50%) scale(${chromeScale})` }}
         onPointerDown={handlePointerDown}
      >
         {/* Hover label, above the stamp. */}
         {type.label ? (
            <span className="pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded border border-border bg-card/95 px-1.5 py-0.5 text-xs text-foreground opacity-0 shadow-sm backdrop-blur-sm transition-opacity group-hover:opacity-100">
               {type.label}
            </span>
         ) : null}

         {/* Selection halo (ring-coloured glow following the stamp's silhouette). */}
         <span style={selected ? { filter: 'drop-shadow(0 0 2px var(--ring)) drop-shadow(0 0 3px var(--ring))' } : undefined}>
            <QuickPinShape shape={type.shape} color={type.color} icon={type.icon} size={STAMP_SIZE} />
         </span>
      </div>
   );
}
