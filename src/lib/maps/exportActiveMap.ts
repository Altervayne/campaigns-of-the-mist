// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Local Imports --
import { exportMapById } from './mapExport';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Drawer Data Layer Imports --
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';

// -- Type Imports --
import type { TFunction } from 'i18next';

/** Exports the active map's tree as a self-contained file. A map saves as it is edited, so the stored tree is current. */
export async function exportActiveMap(t: TFunction): Promise<void> {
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
}
