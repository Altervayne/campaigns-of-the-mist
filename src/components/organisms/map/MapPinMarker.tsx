// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ArrowUpRight, MapPin as MapPinIcon } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { resolvePortalIcon } from '@/lib/board/portalIcons';
import { readableTextColor } from '@/lib/color';
import { MAP_ACCENT_HEX } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapPoi } from '@/lib/types/map';

/*
 * A POI marker in screen space, anchored so the teardrop's TIP sits exactly on the projected world point.
 * Sized in screen px - constant by default, or scaled with the camera zoom via `chromeScale` (size only; the
 * tip stays pinned). The head carries the POI's icon (from the shared portal catalog) tinted by its colour; a corner glyph
 * marks an outbound target (mirrors `BoardPortalItem`'s live affordance); selection is an ephemeral ring;
 * a hover label shows the name. Drag moves the pin (optimistic); a click with no drag selects it; a
 * double-click opens the detail window. The pin owns its pointer handlers and stops a left press from
 * reaching the surface's deselect.
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

/** A classic teardrop, 24 wide x 32 tall, tip at (12,32); the head circle centers near (12,12). */
const TEARDROP_PATH = 'M12 0.5C5.6 0.5 0.5 5.6 0.5 12C0.5 20.5 12 31.5 12 31.5C12 31.5 23.5 20.5 23.5 12C23.5 5.6 18.4 0.5 12 0.5Z';

interface MapPinMarkerProps {
   poi: MapPoi;
   viewport: Viewport;
   selected: boolean;
   /** When false (a creation tool is armed), the marker is inert so the tool's gesture never selects/moves it. */
   interactive: boolean;
   /** When false (the locked View mode), a press can still select/open but never drags the marker. */
   editable: boolean;
   /** When true (excluded by the legend tag filter's dim mode), the marker fades but stays fully interactive. */
   dimmed: boolean;
   /** On-screen size factor (1 = constant size); scales the teardrop about its tip, anchor unchanged. */
   chromeScale: number;
   onSelect: (id: string) => void;
   onOpen: (id: string) => void;
   onMove: (id: string, x: number, y: number) => void;
}

export function MapPinMarker({ poi, viewport, selected, interactive, editable, dimmed, chromeScale, onSelect, onOpen, onMove }: MapPinMarkerProps) {
   const { t } = useTranslation();
   const dragRef = useRef<{ startX: number; startY: number; moved: boolean } | null>(null);

   const screenX = viewport.x + poi.x * viewport.zoom;
   const screenY = viewport.y + poi.y * viewport.zoom;

   // A fresh POI wears the map's identity accent; a user-chosen colour overrides it (per-pin content).
   const fill = poi.color || MAP_ACCENT_HEX;
   // The head glyph: the POI's chosen icon, else a generic pin dot. Tinted for contrast on the filled head.
   const Icon = poi.icon ? resolvePortalIcon(poi.icon) : MapPinIcon;
   const iconColor = readableTextColor(fill);

   const handlePointerDown = (event: ReactPointerEvent) => {
      if (!interactive || event.button !== 0) return;
      event.stopPropagation(); // never start a map pan from a pin
      dragRef.current = { startX: event.clientX, startY: event.clientY, moved: false };
      const onMoveEvent = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!editable) return; // View: a press selects on release, never moves
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         // Screen delta -> world delta (divide by zoom); apply from the pin's live position.
         onMove(poi.id, poi.x + (moveEvent.clientX - drag.startX) / viewport.zoom, poi.y + (moveEvent.clientY - drag.startY) / viewport.zoom);
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMoveEvent);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         // A click with no drag selects; opening the detail window is the double-click below.
         if (drag && !drag.moved) onSelect(poi.id);
      };
      window.addEventListener('pointermove', onMoveEvent);
      window.addEventListener('pointerup', onUp);
   };

   return (
      <div
         // A dimmed POI (tag-filtered in dim mode) fades but keeps every interaction, so its window/toolbar
         // still work; this is intentional and unlike the inert quick stamps.
         // z-[25] rides above the z-20 path/measurement layers (a point marker sits over the routes) but below the screen chrome (z-30) and windows.
         className={cn('group absolute z-[25]', interactive ? 'cursor-pointer' : 'pointer-events-none', dimmed && 'opacity-40')}
         // Scale about the tip so the teardrop grows/shrinks while its point stays pinned to the world anchor.
         style={{ left: screenX, top: screenY, transform: `translate(-50%, -100%) scale(${chromeScale})`, transformOrigin: 'bottom center' }}
         onPointerDown={handlePointerDown}
         onDoubleClick={interactive ? () => onOpen(poi.id) : undefined}
      >
         {/* Hover name label, above the head. */}
         {poi.name ? (
            <span className="pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded border border-border bg-card/95 px-1.5 py-0.5 text-xs text-foreground opacity-0 shadow-sm backdrop-blur-sm transition-opacity group-hover:opacity-100">
               {poi.name}
            </span>
         ) : null}

         {/* The teardrop head. Selection is a ring-coloured halo that follows the outline (a glow, so it
             never draws a circle inside the teardrop). */}
         <span className="relative block" style={{ width: 24, height: 32 }}>
            <svg
               viewBox="0 0 24 32"
               width={24}
               height={32}
               className="drop-shadow"
               style={selected ? { filter: 'drop-shadow(0 1px 1px rgb(0 0 0 / 0.25)) drop-shadow(0 0 2px var(--ring)) drop-shadow(0 0 3px var(--ring))' } : undefined}
               aria-hidden
            >
               {/* paint-order:stroke keeps the outline outside the fill, so the head is one solid teardrop. */}
               <path d={TEARDROP_PATH} fill={fill} stroke="white" strokeWidth={2.5} paintOrder="stroke" />
            </svg>
            {/* The glyph, centered on the head circle. */}
            <span className="pointer-events-none absolute left-1/2 top-[12px] flex h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center">
               {/* Dynamically resolved icon (static-components is a false positive). */}
               {/* eslint-disable-next-line react-hooks/static-components */}
               <Icon className="h-full w-full" style={{ color: iconColor }} />
            </span>
            {/* Outbound-target corner glyph (this POI opens something). */}
            {poi.target ? (
               <span className="pointer-events-none absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-card text-primary shadow-sm" aria-label={t('MapView.poi.opensTarget')}>
                  <ArrowUpRight className="h-2.5 w-2.5" />
               </span>
            ) : null}
         </span>
      </div>
   );
}
