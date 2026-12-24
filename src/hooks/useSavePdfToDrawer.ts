// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';
import cuid from 'cuid';

// -- Utils Imports --
import { getDrawerItemDisplayPath } from '@/lib/drawer/drawerItemPath';
import { getActivePdfStore } from '@/lib/pdf/pdfStoreRegistry';

// -- Store Imports --
import { useAppGeneralStateActions, useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';
import { useDrawerActions, useDrawerStore } from '@/lib/stores/drawerStore';

/** Saves the active pdf to its linked drawer item, or links it to a new one. Shared by the sidebar and the palette. */
export function useSavePdfToDrawer() {
   const { t: tNotifications } = useTranslation();

   const drawerCurrentFolderId = useDrawerStore((state) => state.currentFolderId);
   const { initiateItemDrop, reloadCurrentFolder } = useDrawerActions();
   const isDrawerOpen = useAppGeneralStateStore((state) => state.isDrawerOpen);
   const { setDrawerOpen } = useAppGeneralStateActions();

   const savePdfToDrawer = async () => {
      const store = getActivePdfStore();
      if (!store) return;
      const { pdfId, drawerItemId } = store.getState();
      if (!pdfId) return;

      if (drawerItemId) {
         try {
            // Plain-save the linked drawer copy; annotations already autosave, so this flushes intent.
            const result = await store.getState().actions.saveToDrawer();
            if (result?.linkedItemUpdated) {
               await reloadCurrentFolder();
               const itemPath = await getDrawerItemDisplayPath(drawerItemId);
               toast.success(`${tNotifications('Notifications.pdf.saved')} ${itemPath}`);
            } else {
               // Dangling link: keep this pdf's identity + link a fresh drawer item (see `useSaveToDrawer`).
               await firstSavePdfAs(cuid());
               toast(tNotifications('Notifications.pdf.linkedItemMissing'));
            }
         } catch {
            toast.error(tNotifications('Notifications.drawer.actionFailed'));
         }
      } else {
         await firstSavePdfAs(cuid());
      }
   };

   /** First-save / dangling-link path: keep the pdf's id, link it to a fresh drawer item. A PDF is read-only, so there is no fork. */
   const firstSavePdfAs = async (newItemId: string) => {
      const store = getActivePdfStore();
      if (!store) return;
      const { pdfId, doc } = store.getState();
      if (!pdfId || !doc) return;

      // Link the working pdf to a new drawer item id (also flushes annotations + reading position);
      // the returned aggregate seeds the drawer item content.
      const aggregate = await store.getState().actions.linkToDrawerItem(newItemId);
      if (!aggregate) return;

      if (!isDrawerOpen) {
         setDrawerOpen(true);
      }

      // A PDF is game-agnostic -> a NEUTRAL drawer item; the naming window finalizes it.
      initiateItemDrop({
         game: 'NEUTRAL',
         type: 'PDF',
         content: aggregate,
         defaultName: doc.title,
         presetId: newItemId,
         parentFolderId: drawerCurrentFolderId ?? undefined,
      });
   };

   return { savePdfToDrawer };
}
