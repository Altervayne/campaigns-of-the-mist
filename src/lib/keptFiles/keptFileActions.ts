// -- Local Imports --
import { triggerBlobDownload } from '@/lib/utils/export-import';
import { getKeptFile } from './keptFileRepository';

// -- Type Imports --
import type { DrawerItem, KeptFileContent } from '@/lib/types/drawer';

/** Downloads the original bytes under the original file name. False when the file is missing. */
export async function downloadKeptFile({ name, content }: Pick<DrawerItem, 'name' | 'content'>): Promise<boolean> {
   const { payloadHash, fileName } = content as KeptFileContent;
   const file = await getKeptFile(payloadHash);
   if (!file) return false;
   // A type of its own could make a browser change the extension.
   triggerBlobDownload(fileName || name, new Blob([file.blob], { type: 'application/octet-stream' }));
   return true;
}
