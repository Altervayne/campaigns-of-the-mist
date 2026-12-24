// -- Local Imports --
import { FEATURE_DRAWER } from '@/features/drawer';
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { getFolderSubtreeRecords, getItem } from '@/lib/drawer/drawerRepository';
import { emptyStoredReferences, readDrawerContent } from '@/lib/storedContent/classifyStoredContent';
import { itemsOfTree } from './keptFileTree';

// -- Type Imports --
import type { Table } from 'dexie';
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { ImportedDrawerData } from '@/lib/drawer/importDrawerData';
import type { Drawer, Folder } from '@/lib/types/drawer';
import type { FullMap } from '@/lib/types/map';
import type { ExportFile } from '@/lib/utils/export-import';

/*
 * Reads back what an import stored and compares it with the file it came from. The file is only let go of when
 * everything in it is there, down to the images, whose failure to be stored does not fail an import.
 */

/** Whether every record holds content this version reads, and the kept files among them have their file. */
async function areReadable(records: readonly DrawerItemRecord[]): Promise<boolean> {
   const found = emptyStoredReferences();
   for (const { id, name, type, content } of records) readDrawerContent(type, content, found, { path: id, name });
   return found.unreadable.size === 0 && found.anyStore.size === 0 && hasEvery(db.keptFiles, [...found.keptFiles]);
}

async function hasEvery(table: Table, hashes: readonly string[]): Promise<boolean> {
   return (await table.where('hash').anyOf([...hashes]).count()) === hashes.length;
}

/** Whether the imported pdf `itemId` is whole. Its bytes are those of the kept file, so the hash is the same. */
export async function isPdfStored(itemId: string, hash: string): Promise<boolean> {
   const item = await getItem(itemId);
   if (item?.type !== 'PDF' || !(await areReadable([item]))) return false;
   return (item.content as { assetHash?: unknown }).assetHash === hash && hasEvery(db.pdfAssets, [hash]);
}

/** Whether everything in the export `data` is stored. `itemId` is the item it became, unless it became a folder. */
export async function isExportStored(data: ExportFile, { type, id, leftOut }: ImportedDrawerData, itemId: string): Promise<boolean> {
   const hasImages = (await hasEvery(db.assets, Object.keys(data.assets ?? {}))) && (await hasEvery(db.mapAssets, Object.keys(data.mapAssets ?? {})));
   if (!hasImages) return false;

   if (type === 'FOLDER' || type === 'FULL_DRAWER') {
      const { itemRecords } = await getFolderSubtreeRecords(id);
      return itemRecords.length === itemsOfTree(data.content as Folder | Drawer).length - leftOut.length && areReadable(itemRecords);
   }

   const item = await getItem(itemId);
   if (!item || item.type !== (type === 'FULL_MAP' ? 'MAP' : type) || !(await areReadable([item]))) return false;
   return type !== 'FULL_MAP' || !!(await FEATURE_DRAWER.hasWholeMap?.(id, data.content as FullMap));
}
