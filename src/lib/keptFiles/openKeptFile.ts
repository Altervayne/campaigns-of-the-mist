// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Local Imports --
import { hashBytes } from '@/lib/assets/processImage';
import { drawerCommandEngine } from '@/lib/drawer/drawerCommandEngine';
import { rebuildFolderTree } from '@/lib/drawer/drawerFolderTree';
import { getItem } from '@/lib/drawer/drawerRepository';
import { keptFileUnavailableReason } from '@/lib/drawer/unavailableReason';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useTagsStore } from '@/lib/stores/tagsStore';
import { isDemoDrawerActive } from '@/lib/tutorial/demo/demoDrawerBackend';
import { convertKeptItem } from './convertKeptItem';
import { getKeptFile } from './keptFileRepository';
import { toastWithLeftOut } from './leftOutToast';
import { mayOpenKeptFile } from './readDrawerFile';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { KeptFileContent } from '@/lib/types/drawer';

/*
 * Opening a kept file, from any surface: one this version can read by now becomes a usable item, and any other
 * says why it is not opened. It runs once per item at a time, across tabs where the browser has locks.
 */

const opening = new Set<string>();

async function runOnce(itemId: string, work: () => Promise<void>): Promise<void> {
   if (opening.has(itemId)) return;
   opening.add(itemId);
   try {
      if ('locks' in navigator) await navigator.locks.request(`kept-file:${itemId}`, { ifAvailable: true }, (lock) => (lock ? work() : undefined));
      else await work();
   } finally {
      opening.delete(itemId);
   }
}

/** Shows what is stored now. Reloading the tags runs an active search again. */
async function refreshDrawer(itemId: string): Promise<void> {
   try {
      void rebuildFolderTree();
      await useDrawerStore.getState().actions.reloadCurrentFolder();
      const tagActions = useTagsStore.getState().actions;
      await tagActions.reload();
      await tagActions.loadEntityTags('drawerItem', itemId);
   } catch (error) {
      console.error('Failed to refresh the drawer:', error);
   }
}

async function open(itemId: string, t: TFunction): Promise<void> {
   const item = await getItem(itemId);
   if (item && item.type !== 'KEPT_FILE') {
      // Another tab opened it since this one listed it.
      await refreshDrawer(itemId);
      toast.success(t('Notifications.drawer.keptFileOpened'));
      return;
   }
   const content = item?.content as KeptFileContent | undefined;
   const stored = content && (await getKeptFile(content.payloadHash));
   if (!item || !stored) {
      toast(t('Notifications.drawer.keptFileMissing'));
      if (!item) await refreshDrawer(itemId);
      return;
   }

   const id = mayOpenKeptFile(content) ? toast.loading(t('Notifications.drawer.keptFileOpening')) : undefined;
   const say = (key: string) => (id ? toast(t(key), { id }) : toast(t(key)));
   try {
      if ((await hashBytes(await stored.blob.arrayBuffer())) !== content.payloadHash) {
         say('Notifications.drawer.keptFileDamaged');
         return;
      }
      const type = content.sourceType === 'PDF' ? 'application/pdf' : '';
      const converted = await convertKeptItem(item, new File([stored.blob], content.fileName, { type }));
      if (!converted) {
         const reason = keptFileUnavailableReason(content);
         say(reason ? `Unavailable.keptFileToast.${reason}` : 'Notifications.drawer.keptFileNotOpened');
         return;
      }
      // Older entries describe the item as the kept file it was: undoing or redoing one would delete what it is now.
      drawerCommandEngine.clear();
      await refreshDrawer(itemId);
      toastWithLeftOut(t(`Notifications.drawer.${converted.isFolder ? 'keptFileOpenedAsFolder' : 'keptFileOpened'}`), converted.leftOut, t, id);
   } catch (error) {
      console.error('Failed to open a kept file:', error);
      const isStillKept = await getItem(itemId).then((now) => now?.type === 'KEPT_FILE', () => true);
      await refreshDrawer(itemId);
      if (isStillKept) toast.error(t('Notifications.drawer.keptFileOpenFailed'), { id });
      // The user deleted it, or another tab opened it, while its file was read.
      else if (id) toast.dismiss(id);
   }
}

/** Every way to open a kept file ends here. A lesson's Drawer writes nothing. */
export async function openKeptFile(itemId: string, t: TFunction): Promise<void> {
   if (isDemoDrawerActive()) return;
   await runOnce(itemId, () => open(itemId, t));
}
