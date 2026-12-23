// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { replaceMapSubtree, snapshotMapSubtree } from '@/lib/maps/mapCascade';
import { reconcileMapItemOnPark } from '@/lib/maps/mapDrawerItem';
import { exportMapById } from '@/lib/maps/mapExport';
import { importMapTree } from '@/lib/maps/mapImport';
import { notifyMapUpdated } from '@/lib/maps/mapUpdateToast';
import { normalizeFullMap } from '@/lib/maps/normalizeFullMap';
import { reIdMapTree } from '@/lib/maps/reIdMapTree';
import { openPickedFile, readUpdateFile } from './sidebarFiles';

// -- Store and Hook Imports --
import { useTabManagerActions } from '@/lib/character/tabManagerStore';
import { useDrawerActions } from '@/lib/stores/drawerStore';
import { useMapStore } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { FullMap } from '@/lib/types/map';
import type { ConfirmDialog } from '@/components/organisms/sidebar/SidebarUpdateDialogs';
import type { FileOpeners } from './sidebarFiles';

/** The file commands of a map: export, import, and update in place, which its toast can undo. */
export function useMapFileIO() {
   const { t } = useTranslation();
   const { openMapTab } = useTabManagerActions();
   const { reloadCurrentFolder } = useDrawerActions();
   // Parsed and waiting for the confirm, still with the file's own ids.
   const [pending, setPending] = useState<FullMap | null>(null);

   const exportFile = async () => {
      const rootMapId = useMapStore.getState().activeMapId;
      if (!rootMapId) return;
      try {
         // Resolve the map's drawer item so its own whole-map tag travels alongside the locations' tags.
         const drawerItemId = (await getMapItemIdMap()).get(rootMapId);
         await exportMapById(rootMapId, drawerItemId);
         toast.success(t('Notifications.map.fileExported'));
      } catch {
         toast.error(t('Notifications.general.exportError'));
      }
   };

   const openers: FileOpeners = {
      FULL_MAP: async ({ content, tags }) => {
         const rootId = await importMapTree(content as FullMap, undefined, tags);
         await reloadCurrentFolder();
         await openMapTab(rootId);
         toast.success(t('Notifications.map.fileImported'));
      },
   };
   const importFile = (file: File) => openPickedFile(file, openers, t);

   const updateFromFile = (file: File) => readUpdateFile(file, {
      fileType: 'FULL_MAP',
      hasTarget: () => !!useMapStore.getState().activeMapId,
      stash: ({ content }) => setPending(content as FullMap),
      errorKey: () => 'Notifications.general.importFailed',
   }, t);

   const confirmUpdate = async () => {
      const existingRootId = useMapStore.getState().activeMapId;
      if (!pending || !existingRootId) { setPending(null); return; }
      setPending(null);
      try {
         // Retain the current tree so the update is undoable (a map has no drawer copy to fall back on).
         const old = await snapshotMapSubtree(existingRootId);
         const normalized = normalizeFullMap(pending);
         // Preserve the ROOT id so the drawer-item link and any inbound `cotm://map/<root>` portal survive;
         // every descendant gets fresh ids.
         const { tree: reIded } = reIdMapTree(normalized, { forcedRootId: existingRootId });
         const oldRoot = old?.maps.find((node) => node.id === existingRootId);
         const root = reIded.maps.find((node) => node.parentMapId === null);
         if (root && oldRoot) {
            // Keep the identity-stable root fields; take image/legend/lock/children/name from the file.
            root.order = oldRoot.order;
            root.createdAt = oldRoot.createdAt;
            root.parentMapId = null;
            root.updatedAt = Date.now();
         }
         await replaceMapSubtree(existingRootId, reIded);
         await reconcileMapItemOnPark(existingRootId);
         useMapStore.getState().actions.reloadActiveMap();
         if (old) {
            notifyMapUpdated(async () => {
               await replaceMapSubtree(existingRootId, old);
               await reconcileMapItemOnPark(existingRootId);
               useMapStore.getState().actions.reloadActiveMap();
            });
         } else {
            toast.success(t('Notifications.map.updatedFromFile'));
         }
      } catch (error) {
         console.error('Failed to update map from file:', error);
         toast.error(t('Notifications.general.importFailed'));
      }
   };

   const updateDialog: ConfirmDialog = {
      id: 'map.updateFromFile',
      isOpen: pending !== null,
      title: 'WorkspacePage.SidebarMenu.updateMapConfirmTitle',
      description: 'WorkspacePage.SidebarMenu.updateMapConfirmDescription',
      confirmLabel: 'WorkspacePage.SidebarMenu.updateConfirmButton',
      onConfirm: () => void confirmUpdate(),
      onClose: () => setPending(null),
   };

   return { openers, exportFile, importFile, updateFromFile, updateDialog };
}
