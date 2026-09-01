// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ArrowUpRight, MapPin as MapPinIcon } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { resolvePortalIcon } from '@/lib/board/portalIcons';
import { readableTextColor } from '@/lib/color';
import { MAP_VISUAL } from '@/lib/constants/gameVisuals';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapPoi } from '@/lib/types/map';

/*
 * A POI marker in screen space, anchored so the teardrop's TIP sits exactly on the projected world point
 * (constant on-screen size at any zoom - the universal map-pin read, not a shape that scales with the map).
 * The head carries the POI's icon (from the shared portal catalog) tinted by its colour; a corner glyph
 * marks an outbound target (mirrors `BoardPortalItem`'s live affordance); selection is an ephemeral ring;
 * a hover label shows the name. Drag moves the pin (optimistic); a click with no drag selects + opens the
 * detail window. The pin owns its pointer handlers and stops propagation so it never pans the map.
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;

/** A classic teardrop, 24 wide x 32 tall, tip at (12,32); the head circle centers near (12,12). */
const TEARDROP_PATH = 'M12 0.5C5.6 0.5 0.5 5.6 0.5 12C0.5 20.5 12 31.5 12 31.5C12 31.5 23.5 20.5 23.5 12C23.5 5.6 18.4 0.5 12 0.5Z';

/** The map's identity accent (from {@link MAP_VISUAL}) as a hex, so a colourless POI still reads as a map pin. */
const MAP_ACCENT_HEX = `#${MAP_VISUAL.accentRgb.split(' ').map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;

interface MapPinMarkerProps {
   poi: MapPoi;
   viewport: Viewport;
   selected: boolean;
   /** When false (a placement tool is armed), the marker is inert so a drag never selects/opens. */
   interactive: boolean;
   /** The select tool is active: a click selects only (no detail window opens). */
   selecting: boolean;
   onSelect: (id: string) => void;
   onOpen: (id: string) => void;
   onMove: (id: string, x: number, y: number) => void;
}

export function MapPinMarker({ poi, viewport, selected, interactive, selecting, onSelect, onOpen, onMove }: MapPinMarkerProps) {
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
         if (drag && !drag.moved) {
            onSelect(poi.id);
            // The select tool selects only; panning selects AND opens the detail window.
            if (!selecting) onOpen(poi.id);
         }
      };
      window.addEventListener('pointermove', onMoveEvent);
      window.addEventListener('pointerup', onUp);
   };

   return (
      <div
         className={cn('group absolute', interactive ? 'cursor-pointer' : 'pointer-events-none')}
         style={{ left: screenX, top: screenY, transform: 'translate(-50%, -100%)' }}
         onPointerDown={handlePointerDown}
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
               style={selected ? { filter: 'drop-shadow(0 1px 1px rgb(0 0 0 / 0.25)) drop-shadow(0 0 2px rgb(var(--ring))) drop-shadow(0 0 3px rgb(var(--ring)))' } : undefined}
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
