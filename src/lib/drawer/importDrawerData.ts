// -- Local Imports --
import { applyTagsAndReload } from './drawerImportActions';
import { FEATURE_DRAWER } from '@/features/drawer';
import { harmonizeData } from '@/lib/harmonization';
import { restoreKeptFiles } from '@/lib/keptFiles/keptFileTree';

// -- Type Imports --
import type { ApplyTags, DrawerImportActions } from './drawerImportActions';
import type { Drawer, DrawerItemContent, Folder } from '@/lib/types/drawer';
import type { FullMap } from '@/lib/types/map';
import type { ExportableItemType, ExportFile } from '@/lib/utils/export-import';

/** Where an import goes. A whole Drawer becomes a folder with a name and a place of its own. */
export interface DrawerImportPlace {
   folderId: string | null;
   drawerFolder: { name: string; parentFolderId: string | null };
}

export interface ImportedDrawerData {
   type: ExportableItemType;
   /** The folder or item made from the file. For a map, the root of its tree. */
   id: string;
   /** The names of the items the file could not give back. */
   leftOut: readonly string[];
}

/** Files the content of an export the Drawer read. Null, with nothing filed, when the Drawer does not take its type. */
export async function importDrawerData(
   data: ExportFile,
   { folderId, drawerFolder }: DrawerImportPlace,
   actions: DrawerImportActions,
   applyTags: ApplyTags = applyTagsAndReload,
): Promise<ImportedDrawerData | null> {
   const { fileType: type, tags } = data;
   // Harmonize the parsed payload BEFORE persisting - file import is the only path 1.x data
   // takes into 2.0, so a drawer / folder / loose item must be migrated the same way the
   // character path migrates its sheet. `harmonizeData` recurses into the drawer / folder
   // tree and normalizes each item (tracker content + wrapper game, tag-list upgrades).
   const migratedContent = harmonizeData(data.content, type);

   switch (type) {
      case 'FULL_DRAWER': {
         const { tree, files, leftOut } = await restoreKeptFiles(migratedContent as Drawer, data.keptFiles);
         const id = await actions.importDrawerAsFolder(tree, drawerFolder.name, tags, files, drawerFolder.parentFolderId ?? undefined);
         return { type, id, leftOut };
      }

      case 'FOLDER': {
         const { tree, files, leftOut } = await restoreKeptFiles(migratedContent as Folder, data.keptFiles);
         return { type, id: await actions.addImportedFolder(tree, folderId ?? undefined, tags, files), leftOut };
      }

      case 'FULL_MAP': {
         // A map is a durable tree, not an inline item copy: materialize it into the map repositories and
         // mint its reference in the folder (no tab opened - a drawer import lands in the drawer).
         const id = await FEATURE_DRAWER.importMap?.(data.content as FullMap, folderId, tags, applyTags);
         return id === undefined ? null : { type, id, leftOut: [] };
      }

      case 'CUSTOM_THEME':
      case 'CARD_PALETTE':
      case 'STENCIL':
      case 'TAG':
      case 'TAG_LIBRARY':
      case 'PDF':
      case 'KEPT_FILE':
         // Themes, card palettes, stencils, tags, and tag libraries live in app settings (imported from
         // their own manager), not the drawer. A PDF is not a `.cotm` type at all - it imports as a raw
         // `.pdf` file, and what stands for a kept file is worth nothing without it.
         return null;

      default:
         return { type, id: await actions.addImportedItem(migratedContent as DrawerItemContent, type, data.game, folderId ?? undefined, tags), leftOut: [] };
   }
}
