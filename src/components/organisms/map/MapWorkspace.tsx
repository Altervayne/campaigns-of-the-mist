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
import { MistSpinner } from '@/components/molecules/MistSpinner';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { estimateStorageUsage, STORAGE_SOFT_CAP_BYTES } from '@/lib/assets/assetGarbageCollector';

/*
 * The Maps workspace surface. Reads the active map from the singleton store (the TabManager points it on
 * activation) and switches between: a spinner while the node loads, the empty-state importer until an
 * image is set, and the pan/zoom image layer once it is. Owns the import flow (decode + store, with an
 * overlay while it runs) and flushes the pending viewport save on unmount, since the surface unmounts on
 * a tab switch with no onBlur.
 */

export function MapWorkspace() {
   const { t } = useTranslation();
   const map = useMapStore((state) => state.map);
   const status = useMapStore((state) => state.status);
   const importing = useMapStore((state) => state.importing);
   const { setImage, flushViewport } = useMapStore((state) => state.actions);

   // The surface unmounts on tab switch (no onBlur), so persist any pending camera on the way out.
   useEffect(() => () => flushViewport(), [flushViewport]);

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
         {!map || status === 'loading' ? (
            <div className="flex h-full items-center justify-center text-muted-foreground">
               <MistSpinner variant="disc" size={32} label={t('MapView.loading')} />
            </div>
         ) : map.imageAssetHash ? (
            <>
               {/* Key by id so switching between two map tabs remounts the layer (fresh camera seed + textures). */}
               <MapImageLayer key={map.id} map={map} />
               <MapTileProgressChip />
               {map.tileset?.status === 'error' ? (
                  <div className="absolute bottom-4 left-4 z-10 rounded-lg border border-border bg-card/90 px-3 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur-sm">
                     {t('MapView.tilingFailed')}
                  </div>
               ) : null}
            </>
         ) : (
            <MapEmptyState onImport={(file) => void handleImport(file)} />
         )}

         {importing ? <MapImportOverlay /> : null}
      </div>
   );
}
