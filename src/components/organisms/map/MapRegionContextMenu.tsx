// -- React Imports --
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, Info, Link2, PackageOpen, RotateCcw, SquareArrowOutUpRight, Trash2, Unlink, Wrench, type LucideIcon } from 'lucide-react';

// -- Library Imports --
import toast from 'react-hot-toast';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { MapRegion } from '@/lib/types/map';

/*
 * A region's right-click menu: Enter / Details, the Sub-area actions (Extract/Link or Change/Unlink or the
 * broken-link repair, by state), then Delete - portaled to the body at the cursor (screen space) so it clears the
 * map surface and stays a constant on-screen size. A full-viewport backdrop catches the dismiss press; Escape
 * closes. The Sub-area + Delete rows are Edit-mode only. Theme-tokened. A press inside the menu is stopped so it
 * never reaches the surface (which would deselect or start a pan).
 */

/** Estimated menu size for cursor-edge clamping (width matches `w-44`, height ~ one row per action). */
const MENU_WIDTH = 176;
const ROW_HEIGHT = 34;
const EDGE_MARGIN = 8;

interface MapRegionContextMenuProps {
   region: MapRegion;
   /** Cursor point (viewport coords) the menu opens at, before edge-clamping. */
   screen: { x: number; y: number };
   /** When false (the locked View mode), the Sub-area actions + Delete are omitted; Enter + Details stay. */
   editable: boolean;
   onEnter: (region: MapRegion) => void;
   onDetails: (region: MapRegion) => void;
   onDelete: (region: MapRegion) => void;
   onClose: () => void;
}

export function MapRegionContextMenu({ region, screen, editable, onEnter, onDetails, onDelete, onClose }: MapRegionContextMenuProps) {
   const { t } = useTranslation();
   const { requestRegionOp, convertRegionLink } = useMapActions();
   const openMapTab = useTabManagerStore((state) => state.actions.openMapTab);
   const broken = useMapStore((state) => state.brokenLinkRegionIds).includes(region.id);
   const extractable = useMapStore((state) => state.extractableRegionIds).includes(region.id);

   useEffect(() => {
      const onKey = (event: KeyboardEvent) => {
         if (event.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
   }, [onClose]);

   const run = (action: () => void) => () => { action(); onClose(); };

   // The state-dependent Sub-area rows (Edit mode only), between Details/Enter and Delete.
   const subAreaRows: { key: string; icon: LucideIcon; label: string; run: () => void; destructive?: boolean }[] = [];
   if (editable) {
      if (region.target.kind === 'owned') {
         if (extractable) subAreaRows.push({ key: 'extract', icon: PackageOpen, label: t('MapView.subArea.extract'), run: () => requestRegionOp('extract', region.id) });
         subAreaRows.push({ key: 'link', icon: Link2, label: t('MapView.subArea.link'), run: () => requestRegionOp('link', region.id) });
      } else if (broken) {
         subAreaRows.push({ key: 'fix', icon: Wrench, label: t('MapView.subArea.fixBroken'), run: () => requestRegionOp('link', region.id) });
         subAreaRows.push({ key: 'convert', icon: RotateCcw, label: t('MapView.subArea.convert'), run: () => { void convertRegionLink(region.id); toast.success(t('Notifications.map.linkConverted')); } });
      } else {
         subAreaRows.push({ key: 'openTab', icon: SquareArrowOutUpRight, label: t('MapView.subArea.openInTab'), run: () => { if (region.target.kind === 'link') void openMapTab(region.target.mapId); } });
         subAreaRows.push({ key: 'change', icon: Link2, label: t('MapView.subArea.change'), run: () => requestRegionOp('link', region.id) });
         subAreaRows.push({ key: 'unlink', icon: Unlink, label: t('MapView.subArea.unlink'), run: () => { void convertRegionLink(region.id); toast.success(t('Notifications.map.linkConverted')); } });
      }
   }

   // Row count for edge clamping: Enter + Details, the Sub-area rows, plus Delete in Edit.
   const rows = 2 + subAreaRows.length + (editable ? 1 : 0);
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
            <button type="button" className={itemClass} onClick={run(() => onEnter(region))}>
               <ChevronRight className="h-4 w-4 shrink-0 text-primary" />
               {t('MapView.region.enter')}
            </button>
            <button type="button" className={itemClass} onClick={run(() => onDetails(region))}>
               <Info className="h-4 w-4 shrink-0 text-muted-foreground" />
               {t('MapView.region.open')}
            </button>
            {subAreaRows.length > 0 ? <div className="my-1 h-px bg-border" /> : null}
            {subAreaRows.map((row) => {
               const Icon = row.icon;
               return (
                  <button key={row.key} type="button" className={itemClass} onClick={run(row.run)}>
                     <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                     {row.label}
                  </button>
               );
            })}
            {editable ? (
               <>
                  <div className="my-1 h-px bg-border" />
                  <button type="button" className={cn(itemClass, 'text-destructive hover:bg-destructive/15')} onClick={run(() => onDelete(region))}>
                     <Trash2 className="h-4 w-4 shrink-0" />
                     {t('MapView.region.delete')}
                  </button>
               </>
            ) : null}
         </div>
      </div>,
      document.body,
   );
}
