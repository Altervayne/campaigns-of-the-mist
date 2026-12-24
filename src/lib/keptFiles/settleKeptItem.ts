// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { deleteItem } from '@/lib/drawer/drawerRepository';
import { applyImportedTags } from '@/lib/tags/tagPortability';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { KeptFileContent } from '@/lib/types/drawer';
import type { ExportedTagChannel } from '@/lib/utils/export-import';

/*
 * The writes that end the opening of a kept file, each one transaction with the tags the file carried: all of it
 * is stored or none. The kept item is read again first, and one that was deleted or opened meanwhile stops them.
 */

/** The tags of a file, with the ids its entities have here. */
export interface CarriedTags {
   tags: ExportedTagChannel;
   remap: Map<string, string>;
}

const TABLES = [db.folders, db.items, db.tags, db.tagAssignments];

async function requireKeptItem({ id, content }: DrawerItemRecord): Promise<void> {
   const stored = await db.items.get(id);
   const isSame = stored?.type === 'KEPT_FILE' && (stored.content as KeptFileContent).payloadHash === (content as KeptFileContent).payloadHash;
   if (!isSame) throw new Error(`Kept item ${id} changed while its file was read.`);
}

async function applyCarried(carried: readonly CarriedTags[]): Promise<void> {
   for (const { tags, remap } of carried) await applyImportedTags(tags, remap);
}

/** The kept item takes over what the imported item is, and the imported item goes. Its id, name, place and tags stay. */
export function becomeImportedItem(kept: DrawerItemRecord, importedId: string, carried: readonly CarriedTags[]): Promise<void> {
   return db.transaction('rw', TABLES, async () => {
      await requireKeptItem(kept);
      const imported = await db.items.get(importedId);
      if (!imported) throw new Error(`Imported item ${importedId} is gone.`);
      const { type, game, content } = imported;
      await deleteItem(importedId);
      await db.items.update(kept.id, { type, game, content, updatedAt: Date.now() });
      await applyCarried(carried.map(({ tags, remap }) => ({
         tags,
         remap: new Map([...remap].map(([entity, id]) => [entity, id === importedId ? kept.id : id])),
      })));
   });
}

/** The kept item goes, now that the folder made from its file is there. */
export function giveWayToFolder(kept: DrawerItemRecord, folderId: string, carried: readonly CarriedTags[]): Promise<void> {
   return db.transaction('rw', TABLES, async () => {
      await requireKeptItem(kept);
      if (!(await db.folders.get(folderId))) throw new Error(`Imported folder ${folderId} is gone.`);
      await deleteItem(kept.id);
      await applyCarried(carried);
   });
}
