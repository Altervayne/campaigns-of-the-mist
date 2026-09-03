// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { X } from 'lucide-react';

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
 * type label + a delete affordance (there is no detail window - promoting a stamp to a POI is deferred). A
 * dimmed stamp (filtered out in the legend) fades and goes inert.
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
   onDelete: (id: string) => void;
}

export function QuickPinMarker({ pin, type, viewport, interactive, selected, dimmed, chromeScale, onSelect, onMove, onDelete }: QuickPinMarkerProps) {
   const { t } = useTranslation();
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
         // A click (no drag) selects the stamp so it can be deleted.
         if (drag && !drag.moved) onSelect(pin.id);
      };
      window.addEventListener('pointermove', onMoveEvent);
      window.addEventListener('pointerup', onUp);
   };

   return (
      <div
         className={cn('group absolute', live ? 'cursor-pointer' : 'pointer-events-none', dimmed && 'opacity-30')}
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

         {/* Delete affordance, revealed on hover. */}
         {live ? (
            <button
               type="button"
               onPointerDown={(event) => event.stopPropagation()}
               onClick={() => onDelete(pin.id)}
               title={t('MapView.quickPin.deleteStamp')}
               aria-label={t('MapView.quickPin.deleteStamp')}
               className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full border border-border bg-card text-muted-foreground opacity-0 shadow-sm transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100"
            >
               <X className="h-2.5 w-2.5" />
            </button>
         ) : null}
      </div>
   );
}
