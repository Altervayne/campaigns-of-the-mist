// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { getDrawerItemDisplayPath } from '@/lib/drawer/drawerItemPath';
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { cloneMapSubtree } from '@/lib/maps/mapClone';
import { saveMapTree } from '@/lib/maps/mapDrawerItem';

// -- Store Imports --
import { useTabManagerActions } from '@/lib/character/tabManagerStore';
import { useDrawerActions, useDrawerStore } from '@/lib/stores/drawerStore';
import { useMapStore } from '@/lib/stores/mapStore';

/**
 * Save and Save-As of the active map, shared by the sidebar and the palette. A map is a REFERENCE drawer item
 * (auto-minted at creation), and every edit persists optimistically, so Save is a reconcile of the item's
 * name/date - never a serialize of the tree. Save-As deep-copies the tree to a fresh identity (new drawer item in
 * the current folder) and opens the copy.
 */
export function useSaveMapToDrawer() {
   const { t: tNotifications } = useTranslation();

   const drawerCurrentFolderId = useDrawerStore((state) => state.currentFolderId);
   const { reloadCurrentFolder } = useDrawerActions();
   const { openMapTab } = useTabManagerActions();

   const saveMapToDrawer = async () => {
      const rootMapId = useMapStore.getState().activeMapId;
      if (!rootMapId) return;
      try {
         await saveMapTree(rootMapId);
         await reloadCurrentFolder();
         const itemId = (await getMapItemIdMap()).get(rootMapId);
         if (itemId) {
            const itemPath = await getDrawerItemDisplayPath(itemId);
            toast.success(`${tNotifications('Notifications.map.saved')} ${itemPath}`);
         }
      } catch {
         toast.error(tNotifications('Notifications.drawer.actionFailed'));
      }
   };

   const saveMapAsToDrawer = async () => {
      const rootMapId = useMapStore.getState().activeMapId;
      if (!rootMapId) return;
      try {
         const newRootId = await cloneMapSubtree(rootMapId, drawerCurrentFolderId ?? null);
         await reloadCurrentFolder();
         await openMapTab(newRootId);
         toast.success(tNotifications('Notifications.map.duplicated'));
      } catch {
         toast.error(tNotifications('Notifications.drawer.actionFailed'));
      }
   };

   return { saveMapToDrawer, saveMapAsToDrawer };
}
