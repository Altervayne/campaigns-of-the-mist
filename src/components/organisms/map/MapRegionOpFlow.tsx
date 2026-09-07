// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Library Imports --
import toast from 'react-hot-toast';

// -- Component Imports --
import { MapRegionExtractDialog } from './MapRegionExtractDialog';
import { MapLinkPicker } from './MapLinkPicker';
import { MapRegionReplaceConfirm } from './MapRegionReplaceConfirm';

// -- Store Imports --
import { useMapStore, useMapActions, useDisplayedMapRootId } from '@/lib/stores/mapStore';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';

// -- Map Data Imports --
import { willLinkReapOwnedContent } from '@/lib/maps/mapExtractLink';
import { snapshotRegionSubtree } from '@/lib/maps/mapCascade';
import { notifyRegionExtracted, notifyRegionLinked } from '@/lib/maps/mapExtractLinkToast';

/*
 * The single host for the region Extract/Link dialogs, driven by the store's `regionOpRequest` signal so every
 * entry point (the region menu, the detail window, the command palette) opens the same flow. Extract raises a
 * light name+folder dialog; Link raises the maps picker, then - only when re-linking would reap a non-empty owned
 * child - the destructive replace confirm. The store actions run the ops and hand back the reversal; this fires
 * the Open/Undo toasts. Mounted once on the map surface; renders nothing when no flow is pending.
 */

export function MapRegionOpFlow() {
   const { t } = useTranslation();
   const request = useMapStore((state) => state.regionOpRequest);
   const regions = useMapStore((state) => state.regions);
   const brokenIds = useMapStore((state) => state.brokenLinkRegionIds);
   const activeMapId = useMapStore((state) => state.activeMapId);
   const hostRootId = useDisplayedMapRootId();
   const { extractRegion, linkRegion, clearRegionOp } = useMapActions();
   const openMapTab = useTabManagerStore((state) => state.actions.openMapTab);

   // The pending destructive confirm after a link pick over a non-empty owned child.
   const [confirm, setConfirm] = useState<{ mapId: string; name: string; count: number } | null>(null);

   const region = request ? regions.find((entry) => entry.id === request.regionId) ?? null : null;
   if (!request || !region || !hostRootId) return null;

   if (request.op === 'extract') {
      return (
         <MapRegionExtractDialog
            regionLabel={region.label}
            activeMapId={activeMapId}
            onClose={clearRegionOp}
            onExtract={(name, folderId) => {
               void (async () => {
                  try {
                     const result = await extractRegion(region.id, name, folderId);
                     clearRegionOp();
                     if (result) notifyRegionExtracted(name || region.label, () => void openMapTab(result.newRootId), () => void result.undo());
                  } catch {
                     clearRegionOp();
                     toast.error(t('Notifications.map.extractFailed'));
                  }
               })();
            }}
         />
      );
   }

   // Link / Change / Fix all pick a target; the title reflects the region's current state.
   const broken = brokenIds.includes(region.id);
   const pickerTitle = region.target.kind === 'owned'
      ? t('MapView.subArea.link')
      : broken ? t('MapView.subArea.fixBroken') : t('MapView.subArea.change');

   const commitLink = (mapId: string, name: string, confirmReap: boolean) => {
      void (async () => {
         clearRegionOp();
         setConfirm(null);
         try {
            const result = await linkRegion(region.id, mapId, confirmReap);
            if (result) notifyRegionLinked(name, result.reapedNonEmpty, () => void result.undo());
         } catch {
            toast.error(t('Notifications.map.linkFailed'));
         }
      })();
   };

   if (confirm) {
      return (
         <MapRegionReplaceConfirm
            regionLabel={region.label}
            targetName={confirm.name}
            placeCount={confirm.count}
            onCancel={() => setConfirm(null)}
            onReplace={() => commitLink(confirm.mapId, confirm.name, true)}
         />
      );
   }

   return (
      <MapLinkPicker
         hostRootId={hostRootId}
         title={pickerTitle}
         onClose={clearRegionOp}
         onPick={(mapId, name) => {
            void (async () => {
               // A non-empty owned child is reaped by the re-link: gate it behind the destructive confirm.
               if (await willLinkReapOwnedContent(region.id)) {
                  const snapshot = await snapshotRegionSubtree(region.id);
                  setConfirm({ mapId, name, count: snapshot ? snapshot.regions.length + snapshot.pins.length : 0 });
                  return;
               }
               commitLink(mapId, name, false);
            })();
         }}
      />
   );
}
