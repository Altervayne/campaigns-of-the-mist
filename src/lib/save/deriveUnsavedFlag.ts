// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { runDrawerMigrationIfNeeded } from '@/lib/drawer/runDrawerMigration';
import { isDemoId } from '@/lib/tutorial/demo/demoSentinels';
import { isLinkedCopyDirty, isUnlinkedCopyDirty } from './isWorkingCopyDirty';

// -- Type Imports --
import type { GeneralItemType } from '@/lib/types/drawer';
import type { WorkingCopy } from './isWorkingCopyDirty';

/** The drawer item type that holds each kind's saved copy. */
const SAVED_ITEM_TYPE: Record<WorkingCopy['kind'], GeneralItemType> = {
   character: 'FULL_CHARACTER_SHEET',
   board: 'FULL_BOARD',
   note: 'NOTE',
};

/** Whether a drawer item exists. Reads the real table: a tutorial's demo drawer must not hide a saved copy. */
export async function drawerItemExists(drawerItemId: string): Promise<boolean> {
   return (await db.items.where('id').equals(drawerItemId).count()) > 0;
}

/**
 * Whether a stored working copy has work its drawer item does not. A saved copy that cannot be read counts as
 * unsaved, so closing asks instead of deleting. Demo copies belong to a tutorial and never ask.
 */
export async function deriveUnsavedFlag(copy: WorkingCopy, drawerItemId: string | null | undefined): Promise<boolean> {
   if (isDemoId(copy.data.id)) return false;
   try {
      if (!drawerItemId) return isUnlinkedCopyDirty(copy);
      let item = await db.items.get(drawerItemId);
      if (!item) {
         // The one-time drawer migration runs alongside boot, so the item can still be on its way.
         await runDrawerMigrationIfNeeded();
         item = await db.items.get(drawerItemId);
      }
      return isLinkedCopyDirty(copy, item?.type === SAVED_ITEM_TYPE[copy.kind] ? item.content : undefined);
   } catch (error) {
      console.error('Comparing a working copy with its drawer item failed:', error);
      return true;
   }
}
