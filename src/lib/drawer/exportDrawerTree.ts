// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Local Imports --
import { exportEntireDrawerAsNestedTree, exportFolderAsNestedTree, listAllItems } from './drawerRepository';
import { buildKeptFileChannel } from '@/lib/keptFiles/keptFileChannel';
import { itemsOfTree } from '@/lib/keptFiles/keptFileTree';
import { hasKeptFile, keptFileHashesOf } from '@/lib/keptFiles/keptFileRepository';
import { toastWithLeftOut } from '@/lib/keptFiles/leftOutToast';
import { sumBase64 } from '@/lib/keptFiles/embeddedFileLimit';
import { exportToFile, generateExportFilename } from '@/lib/utils/export-import';
import { collectExportedTags } from '@/lib/tags/tagPortability';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { ExportedTagChannel } from '@/lib/utils/export-import';
import type { TaggableEntityType } from '@/lib/tags/tagRecords';
import type { Drawer, DrawerItem, Folder, KeptFileContent } from '@/lib/types/drawer';
import type { PdfDocument } from '@/lib/types/pdf';

/*
 * Exporting a folder or the whole Drawer to one file. Its items' tags and the files kept as is go with it. What
 * the file cannot hold (maps, the bytes of pdfs, kept files over the limit) is reported by name.
 */

/**
 * Collects every contained item's wrapper id as a taggable `drawerItem` ref. Only items carry tags (folders do
 * not). MAP items aren't in the export tree (they're references, dropped upstream), so their tags travel via the
 * map export path, not here.
 */
const collectItemTagRefs = (tree: Folder | Drawer): Array<{ entityType: TaggableEntityType; entityId: string }> =>
   itemsOfTree(tree).map(({ id }) => ({ entityType: 'drawerItem', entityId: id }));

/**
 * Collects the tag channel for a folder/drawer tree (its items' membership + image hashes), swallowing a read
 * hiccup so a tag problem never blocks the file download (a full-drawer backup is user-data safety critical).
 */
async function collectTreeTags(tree: Folder | Drawer): Promise<{ channel: ExportedTagChannel; imageHashes: Set<string> } | undefined> {
   try {
      return await collectExportedTags(collectItemTagRefs(tree));
   } catch (error) {
      console.error('Export: failed to collect tree tags; exporting without them:', error);
      return undefined;
   }
}

/** Writes the file, and returns the names of the kept files that did not fit. */
async function exportTree(tree: Folder | Drawer, type: 'FOLDER' | 'FULL_DRAWER', name: string): Promise<string[]> {
   const kept = itemsOfTree(tree).filter((item) => item.type === 'KEPT_FILE');
   const leftOut: string[] = [];
   const fileName = generateExportFilename('NEUTRAL', type, name);
   await exportToFile(tree, type, 'NEUTRAL', fileName, undefined, await collectTreeTags(tree), async (file) => {
      if (kept.length === 0) return;
      const channel = await buildKeptFileChannel(keptFileHashesOf(kept), sumBase64(file.assets));
      if (Object.keys(channel).length > 0) file.keptFiles = channel;
      for (const item of kept) {
         const { payloadHash } = item.content as KeptFileContent;
         if (!channel[payloadHash] && (await hasKeptFile(payloadHash))) leftOut.push(item.name);
      }
   });
   return leftOut;
}

/** Exports a whole drawer: every item and folder in one file. */
export const exportDrawer = (drawer: Drawer): Promise<string[]> => exportTree(drawer, 'FULL_DRAWER', 'Full Drawer');

/** Whether the export tree drops an item, or carries it without its file. */
const isLeftOut = ({ type, content }: Pick<DrawerItem, 'type' | 'content'>): boolean =>
   type === 'MAP' || (type === 'PDF' && !!(content as PdfDocument).assetHash);

/** The names of what `folderId` holds at any depth, or the whole Drawer for null, that the export tree leaves out. */
async function namesLeftOutOfTree(tree: Folder | Drawer, folderId: string | null): Promise<string[]> {
   const stored = await listAllItems();
   const leftOut = stored.filter(isLeftOut);
   if (folderId === null || leftOut.length === 0) return leftOut.map(({ name }) => name);

   const folderIds = new Set<string>();
   const collect = (folder: Folder): void => {
      folderIds.add(folder.id);
      folder.folders.forEach(collect);
   };
   collect(tree as Folder);
   return leftOut.filter(({ parentFolderId }) => folderIds.has(parentFolderId)).map(({ name }) => name);
}

/** Exports the stored folder, or the whole Drawer for null, and toasts the outcome with the names of what it leaves out. */
export async function exportStoredDrawer(folderId: string | null, t: TFunction): Promise<void> {
   try {
      let tree: Folder | Drawer;
      let tooLarge: string[];
      if (folderId === null) {
         tree = await exportEntireDrawerAsNestedTree();
         tooLarge = await exportDrawer(tree);
      } else {
         tree = await exportFolderAsNestedTree(folderId);
         tooLarge = await exportTree(tree, 'FOLDER', tree.name);
      }
      const leftOut = [...(await namesLeftOutOfTree(tree, folderId)), ...tooLarge];
      const message = t(folderId === null ? 'Notifications.drawer.exported' : 'Notifications.drawer.folderExported');
      toastWithLeftOut(message, leftOut, t);
   } catch (error) {
      console.error('Drawer export failed:', error);
      toast.error(t('Notifications.drawer.actionFailed'));
   }
}
