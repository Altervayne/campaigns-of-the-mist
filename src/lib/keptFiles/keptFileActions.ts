// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Local Imports --
import { getItem } from '@/lib/drawer/drawerRepository';
import { triggerBlobDownload } from '@/lib/utils/export-import';
import { getKeptFile, hasKeptFile } from './keptFileRepository';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { DrawerItem, KeptFileContent } from '@/lib/types/drawer';

/* What can be done with a file kept as is: open it, or get it back. One whose file is missing says so. */

/** Every way to open a kept file ends here. This version can open none, so it says what can be done instead. */
export async function openKeptFile(itemId: string, t: TFunction): Promise<void> {
   const item = await getItem(itemId);
   const hash = (item?.content as KeptFileContent | undefined)?.payloadHash;
   toast(t(hash && (await hasKeptFile(hash)) ? 'Notifications.drawer.keptFileNotOpened' : 'Notifications.drawer.keptFileMissing'));
}

/** Downloads the original bytes under the original file name. False when the file is missing. */
export async function downloadKeptFile({ name, content }: Pick<DrawerItem, 'name' | 'content'>): Promise<boolean> {
   const { payloadHash, fileName } = content as KeptFileContent;
   const file = await getKeptFile(payloadHash);
   if (!file) return false;
   // A type of its own could make a browser change the extension.
   triggerBlobDownload(fileName || name, new Blob([file.blob], { type: 'application/octet-stream' }));
   return true;
}
