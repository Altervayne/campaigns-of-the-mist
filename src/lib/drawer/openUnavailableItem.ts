// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Local Imports --
import { openKeptFile } from '@/lib/keptFiles/openKeptFile';
import { itemUnavailableReason } from './unavailableReason';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { DrawerItem } from '@/lib/types/drawer';

/** Says why this build cannot open the item, changing nothing. False when nothing rules it out. */
export function sayIfUnavailable({ type }: Pick<DrawerItem, 'type'>, t: TFunction): boolean {
   const reason = itemUnavailableReason(type);
   if (reason) toast(t(`Unavailable.itemToast.${reason}`));
   return reason !== null;
}

/** Opening from the Drawer, for an item that does not open the usual way: a kept file, or one this build cannot open. */
export function openFromDrawer(item: Pick<DrawerItem, 'id' | 'type'>, t: TFunction): void {
   if (item.type === 'KEPT_FILE') void openKeptFile(item.id, t);
   else sayIfUnavailable(item, t);
}
