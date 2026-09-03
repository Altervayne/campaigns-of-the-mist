// -- React Imports --
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, Info, Trash2 } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { MapRegion } from '@/lib/types/map';

/*
 * A region's right-click menu: Enter / Details / Delete, portaled to the body at the cursor (screen space)
 * so it clears the map surface and stays a constant on-screen size. A full-viewport backdrop catches the
 * dismiss press; Escape closes. Theme-tokened. A press inside the menu is stopped so it never reaches the
 * surface (which would deselect or start a pan).
 */

/** Estimated menu size for cursor-edge clamping (width matches `w-44`, height ~ one row per action). */
const MENU_WIDTH = 176;
const ROW_HEIGHT = 34;
const EDGE_MARGIN = 8;

interface MapRegionContextMenuProps {
   region: MapRegion;
   /** Cursor point (viewport coords) the menu opens at, before edge-clamping. */
   screen: { x: number; y: number };
   /** When false (the locked View mode), Delete is omitted; Enter + Details stay. */
   editable: boolean;
   onEnter: (region: MapRegion) => void;
   onDetails: (region: MapRegion) => void;
   onDelete: (region: MapRegion) => void;
   onClose: () => void;
}

export function MapRegionContextMenu({ region, screen, editable, onEnter, onDetails, onDelete, onClose }: MapRegionContextMenuProps) {
   const { t } = useTranslation();

   useEffect(() => {
      const onKey = (event: KeyboardEvent) => {
         if (event.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
   }, [onClose]);

   const run = (action: (region: MapRegion) => void) => () => {
      action(region);
      onClose();
   };

   // Shift the menu in so it stays fully on-screen near a viewport edge (Enter + Details, plus Delete in Edit).
   const rows = editable ? 3 : 2;
   const left = Math.min(screen.x, window.innerWidth - MENU_WIDTH - EDGE_MARGIN);
   const top = Math.min(screen.y, window.innerHeight - ROW_HEIGHT * rows - EDGE_MARGIN);

   const itemClass = 'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm text-popover-foreground transition-colors hover:bg-muted cursor-pointer';

   return createPortal(
      // The backdrop catches an outside press (or another right-click) to dismiss.
      <div
         className="fixed inset-0 z-50"
         onPointerDown={(event) => { event.stopPropagation(); onClose(); }}
         onContextMenu={(event) => { event.preventDefault(); onClose(); }}
      >
         <div
            className="absolute w-44 rounded-md border border-border bg-popover/95 p-1 shadow-md backdrop-blur-sm"
            style={{ left, top }}
            onPointerDown={(event) => event.stopPropagation()}
            onContextMenu={(event) => event.preventDefault()}
         >
            <button type="button" className={itemClass} onClick={run(onEnter)}>
               <ChevronRight className="h-4 w-4 shrink-0 text-primary" />
               {t('MapView.region.enter')}
            </button>
            <button type="button" className={itemClass} onClick={run(onDetails)}>
               <Info className="h-4 w-4 shrink-0 text-muted-foreground" />
               {t('MapView.region.open')}
            </button>
            {editable ? (
               <button type="button" className={cn(itemClass, 'text-destructive hover:bg-destructive/15')} onClick={run(onDelete)}>
                  <Trash2 className="h-4 w-4 shrink-0" />
                  {t('MapView.region.delete')}
               </button>
            ) : null}
         </div>
      </div>,
      document.body,
   );
}
