// -- Local Imports --
import { createCreateItemCommand, createImportDrawerAsFolderCommand, createImportFolderCommand } from './drawerCommandEngine';
import { reIdImportedItemContent } from './reIdImportedContent';

// -- Tag Imports --
import { applyImportedTags } from '@/lib/tags/tagPortability';
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Type Imports --
import type { DrawerCommand } from './drawerCommandEngine';
import type { KeptFileInput } from '@/lib/keptFiles/keptFileRecords';
import type { Drawer, DrawerItemContent, Folder, GameSystem, GeneralItemType } from '@/lib/types/drawer';
import type { ExportedTagChannel } from '@/lib/utils/export-import';

/*
 * Files imported content as new drawer items. How a command runs and when the tags of the file are applied is
 * the caller's: the store records both as the user's own edits, while a kept file being opened is no edit, and
 * its tags wait until what was imported has been checked.
 */

/** Applies the tags a file carried. `remap` maps `"${entityType}:${oldEntityId}"` to the id it has here. */
export type ApplyTags = (tags: ExportedTagChannel, remap: Map<string, string>) => Promise<void>;

/** Each returns the id of the item or folder it made. */
export interface DrawerImportActions {
   importDrawerAsFolder: (newDrawer: Drawer, folderName: string, tags?: ExportedTagChannel, keptFiles?: readonly KeptFileInput[], parentFolderId?: string) => Promise<string>;
   addImportedFolder: (folder: Folder, parentFolderId?: string, tags?: ExportedTagChannel, keptFiles?: readonly KeptFileInput[]) => Promise<string>;
   addImportedItem: (itemContent: DrawerItemContent, itemType: GeneralItemType, game: GameSystem, parentFolderId?: string, tags?: ExportedTagChannel) => Promise<string>;
}

/** Applies the tags at once, then reloads the library so a new tag shows without a reload of the app. */
export const applyTagsAndReload: ApplyTags = async (tags, remap) => {
   await applyImportedTags(tags, remap);
   await useTagsStore.getState().actions.reload();
};

export function createDrawerImportActions(run: (command: DrawerCommand) => Promise<void>, applyTags: ApplyTags = applyTagsAndReload): DrawerImportActions {
   /** Re-points the tags of a folder or Drawer file onto the items made from it, by the old->new ids of the import. */
   const applyTreeTags = async (tags: ExportedTagChannel | undefined, itemIdMap: Map<string, string> | null): Promise<void> => {
      if (!tags || !itemIdMap) return;
      const remap = new Map<string, string>();
      for (const [oldId, newId] of itemIdMap) remap.set(`drawerItem:${oldId}`, newId);
      await applyTags(tags, remap);
   };

   return {
      importDrawerAsFolder: async (newDrawer, folderName, tags, keptFiles, parentFolderId) => {
         const command = createImportDrawerAsFolderCommand(newDrawer, folderName, parentFolderId ?? null, keptFiles);
         await run(command);
         await applyTreeTags(tags, command.getItemIdMap());
         return command.getCreatedFolderId() ?? '';
      },
      addImportedFolder: async (folder, parentFolderId, tags, keptFiles) => {
         const command = createImportFolderCommand(folder, parentFolderId ?? null, keptFiles);
         await run(command);
         await applyTreeTags(tags, command.getItemIdMap());
         return command.getCreatedFolderId() ?? '';
      },
      addImportedItem: async (itemContent, itemType, game, parentFolderId, tags) => {
         // Re-ID the imported content by type (cross-ref-safe; the shared rule in `reIdImportedItemContent`
         // keeps a board / journal / note verbatim, routes a character through the aggregate re-id, and
         // deep-re-IDs a cross-ref-free card / tracker / post-it so it can't collide).
         const freshContent = reIdImportedItemContent(itemType, itemContent);
         const name = 'title' in freshContent ? freshContent.title : 'name' in freshContent ? freshContent.name : '';
         const command = createCreateItemCommand({ name, game, type: itemType, content: freshContent, parentFolderId: parentFolderId ?? null });
         await run(command);
         const newItemId = command.getCreatedItemId();
         // A single-item export carries exactly one drawerItem entity, so its in-file id re-points onto this item.
         const oldEntityId = tags?.assignments.find((assignment) => assignment.entityType === 'drawerItem')?.entityId;
         if (tags && newItemId && oldEntityId) await applyTags(tags, new Map([[`drawerItem:${oldEntityId}`, newItemId]]));
         return newItemId ?? '';
      },
   };
}
