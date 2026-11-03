// -- Utils Imports --
import { openElementWindow } from '@/lib/elementWindow/openElementWindow';

/** Opens the drawer item's element window beside its row; a missing row opens at the default placement. */
export function openDrawerItemWindow(itemId: string, label: string, row: Element | null): void {
   openElementWindow({ kind: 'drawerItem', itemId }, { label, anchor: row ? row.getBoundingClientRect() : null });
}
