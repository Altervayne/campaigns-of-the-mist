// -- React Imports --
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Component Imports --
import { MapEmptyState } from './MapEmptyState';
import { MapImageLayer } from './MapImageLayer';
import { MapImportOverlay } from './MapImportOverlay';
import { MapTileProgressChip } from './MapTileProgressChip';
import { MapBreadcrumb } from './MapBreadcrumb';
import { MapToolbar } from './MapToolbar';
import { MapLegendPanel } from './MapLegendPanel';
import { QuickPinPicker } from './QuickPinPicker';
import { MapTransitionController } from './MapTransitionController';
import { MistSpinner } from '@/components/molecules/MistSpinner';
import { MAP_FROST } from './mapChrome';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { estimateStorageUsage, STORAGE_SOFT_CAP_BYTES } from '@/lib/assets/assetGarbageCollector';

/*
 * The Maps workspace surface. A map tab is a tree; this shows the currently displayed node (from the
 * singleton store, whose descent marker the region overlays / breadcrumb drive) and switches between: a
 * spinner while a node loads, the empty-state importer until an image is set, and the pan/zoom image layer
 * once it is. Node content rides a fly-in (`MapTransitionController`); the breadcrumb + toolbar are chrome
 * over it. Owns the import flow, and flushes the pending viewport on unmount (the surface unmounts on a tab
 * switch with no onBlur). Esc drops the region tool, else ascends one level.
 */

export function MapWorkspace() {
   const { t } = useTranslation();
   const map = useMapStore((state) => state.map);
   const status = useMapStore((state) => state.status);
   const importing = useMapStore((state) => state.importing);
   const tool = useMapStore((state) => state.tool);
   const hasLegend = useMapStore((state) => state.legend.length > 0);
   const tilesetStatus = useMapStore((state) => state.map?.tileset?.status);
   const { setImage, flushViewport, goUp, setTool } = useMapStore((state) => state.actions);

   // The surface unmounts on tab switch (no onBlur), so persist any pending camera on the way out.
   useEffect(() => () => flushViewport(), [flushViewport]);

   // Esc: drop the region tool if armed, else ascend one level. Ignore while typing in a field.
   useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
         if (event.key !== 'Escape') return;
         const target = event.target as HTMLElement | null;
         if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
         const state = useMapStore.getState();
         if (state.tool !== 'pan') setTool('pan');
         else if (state.nav.trail.length > 1) goUp();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
   }, [goUp, setTool]);

   const handleImport = useCallback(async (file: File) => {
      const toastId = toast.loading(t('Notifications.map.importing'));
      try {
         await setImage(file);
         toast.success(t('Notifications.map.imported'), { id: toastId });
         // A big battlemap can approach the soft cap; a gentle, non-blocking heads-up points at "Reclaim space".
         const usage = await estimateStorageUsage();
         if (usage !== null && usage > STORAGE_SOFT_CAP_BYTES) {
            toast(t('Notifications.map.storageHigh'));
         }
      } catch {
         toast.error(t('Notifications.general.importFailed'), { id: toastId });
      }
   }, [setImage, t]);

   return (
      <div className="absolute inset-0 bg-background">
         {status === 'loading' && !map ? (
            <div className="flex h-full items-center justify-center text-muted-foreground">
               <MistSpinner variant="disc" size={32} label={t('MapView.loading')} />
            </div>
         ) : null}

         {map ? (
            <MapTransitionController>
               {map.imageAssetHash ? (
                  // Key by id so descending/ascending remounts the layer (fresh camera seed + textures).
                  <MapImageLayer key={map.id} map={map} />
               ) : (
                  <MapEmptyState onImport={(file) => void handleImport(file)} />
               )}
            </MapTransitionController>
         ) : null}

         {/* Chrome over the node content. */}
         <MapBreadcrumb />
         {map?.imageAssetHash ? <MapToolbar /> : null}
         {map?.imageAssetHash && tool === 'quick' ? <QuickPinPicker /> : null}
         {map?.imageAssetHash && hasLegend ? <MapLegendPanel /> : null}
         <MapTileProgressChip />
         {tilesetStatus === 'error' ? (
            <div className={cn('absolute bottom-4 left-4 z-10 rounded-lg px-3 py-1.5 text-xs text-muted-foreground', MAP_FROST)}>
               {t('MapView.tilingFailed')}
            </div>
         ) : null}

         {importing ? <MapImportOverlay /> : null}
      </div>
   );
}
