// -- Local Imports --
import { FEATURE_DRAWER } from '@/features/drawer';
import { createDrawerImportActions } from '@/lib/drawer/drawerImportActions';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { importDrawerData } from '@/lib/drawer/importDrawerData';
import { isExportStored, isPdfStored } from './isImportStored';
import { rawPdfSource, readDrawerFile } from './readDrawerFile';
import { becomeImportedItem, giveWayToFolder } from './settleKeptItem';

// -- Type Imports --
import type { DrawerCommand } from '@/lib/drawer/drawerCommandEngine';
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { KeptFileContent } from '@/lib/types/drawer';
import type { CarriedTags } from './settleKeptItem';

/*
 * Turns a kept file into what it holds. The file goes through the Drawer's own import, beside the kept item and
 * outside the undo history. What that stored is read back, and only then does the kept item give way. Until that
 * last write, a failure takes the import back out and leaves the kept item and its file as they were.
 */

/** What the kept item became: itself, now a usable item, or a folder that took its place. */
export interface ConvertedFile {
   isFolder: boolean;
   leftOut: readonly string[];
}

const mapItemId = async (rootMapId: string): Promise<string> => (await getMapItemIdMap()).get(rootMapId) ?? '';

/** Converts `item`, whose original bytes are `file`. Null when this version cannot open the file. Throws when it fails. */
export async function convertKeptItem(item: DrawerItemRecord, file: File): Promise<ConvertedFile | null> {
   const { sourceType, payloadHash } = item.content as KeptFileContent;
   const folderId = item.parentFolderId === DRAWER_ROOT_PARENT_ID ? null : item.parentFolderId;

   const executed: DrawerCommand[] = [];
   const carried: CarriedTags[] = [];
   let rootMapId: string | null = null;
   const applyTags = async (tags: CarriedTags['tags'], remap: CarriedTags['remap']) => void carried.push({ tags, remap });
   const actions = createDrawerImportActions(async (command) => {
      executed.push(command);
      await command.do();
   }, applyTags);

   const importPdfFile = async (importPdf: NonNullable<typeof FEATURE_DRAWER.importPdf>): Promise<ConvertedFile> => {
      const importedId = await actions.addImportedItem(await importPdf(file), 'PDF', 'NEUTRAL', folderId ?? undefined);
      if (!(await isPdfStored(importedId, payloadHash))) throw new Error('The imported pdf is not whole.');
      await becomeImportedItem(item, importedId, carried);
      return { isFolder: false, leftOut: [] };
   };

   const importExport = async (): Promise<ConvertedFile | null> => {
      const read = await readDrawerFile(file);
      if ('keptSource' in read) return null;
      const place = { folderId, drawerFolder: { name: item.name, parentFolderId: folderId } };
      const imported = await importDrawerData(read.data, place, actions, applyTags);
      if (!imported) return null;
      if (imported.type === 'FULL_MAP') rootMapId = imported.id;

      const isFolder = imported.type === 'FOLDER' || imported.type === 'FULL_DRAWER';
      const importedId = rootMapId ? await mapItemId(rootMapId) : imported.id;
      if (!(await isExportStored(read.data, imported, importedId))) throw new Error('What was imported does not match the file.');
      await (isFolder ? giveWayToFolder : becomeImportedItem)(item, importedId, carried);
      return { isFolder, leftOut: imported.leftOut };
   };

   try {
      if (sourceType !== 'PDF' || !(await rawPdfSource(file))) return await importExport();
      const { importPdf } = FEATURE_DRAWER;
      return importPdf ? await importPdfFile(importPdf) : null;
   } catch (error) {
      for (const command of executed.reverse()) await command.undo();
      if (rootMapId) await FEATURE_DRAWER.deleteMap?.(rootMapId, await mapItemId(rootMapId));
      throw error;
   }
}
