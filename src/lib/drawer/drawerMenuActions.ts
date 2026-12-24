// -- Utils Imports --
import { canExportPdfMarkup } from '@/lib/drawer/exportDrawerItem';
import { itemUnavailableReason } from '@/lib/drawer/unavailableReason';

// -- Type Imports --
import type { DrawerItem } from '@/lib/types/drawer';

/*
 * The ordered action list of the desktop drawer actions menu. The rich card, the compact row, the search
 * result and the folder row all render the same list through one component, so a menu entry is added or
 * reordered here once. Pure: it decides which actions appear and in what order; a surface supplies the
 * handlers.
 */

/** One entry of the drawer actions menu. */
export type DrawerMenuAction =
   | 'OPEN'
   | 'OPEN_IN_WINDOW'
   | 'JUMP_TO'
   | 'RENAME'
   | 'MOVE'
   | 'TAGS'
   | 'EXPORT'
   | 'EXPORT_ANNOTATIONS'
   | 'DELETE';

export interface DrawerItemMenuOptions {
   /** Whether the item's type declares `OPEN_IN_WINDOW`. */
   canOpenInWindow: boolean;
   /** Search results offer "Jump to folder". */
   withJumpTo?: boolean;
   /** False for a content-free search result, which has nothing to export. Defaults to true. */
   withExport?: boolean;
}

/** What the action list reads from an item: a search result carries a type only, no content. */
type DrawerMenuSubject = Pick<DrawerItem, 'type'> & Partial<Pick<DrawerItem, 'content'>>;

/** The actions for a drawer item row, in menu order. */
export function drawerItemMenuActions(item: DrawerMenuSubject, options: DrawerItemMenuOptions): DrawerMenuAction[] {
   const { canOpenInWindow, withJumpTo = false, withExport = true } = options;
   const actions: DrawerMenuAction[] = [];
   // A map without maps can be neither exported nor deleted, and an unknown type cannot be exported.
   const reason = itemUnavailableReason(item.type);
   if (item.type === 'KEPT_FILE' || reason === 'maps' || reason === 'pdfs') actions.push('OPEN');
   if (canOpenInWindow) actions.push('OPEN_IN_WINDOW');
   if (withJumpTo) actions.push('JUMP_TO');
   actions.push('RENAME', 'MOVE', 'TAGS');
   if (withExport && reason !== 'maps' && reason !== 'newer') {
      actions.push('EXPORT');
      if (item.content !== undefined && canExportPdfMarkup({ type: item.type, content: item.content })) {
         actions.push('EXPORT_ANNOTATIONS');
      }
   }
   if (reason !== 'maps') actions.push('DELETE');
   return actions;
}

/** The actions for a folder row, in menu order. A folder is not an item: no window, no tags. */
export function drawerFolderMenuActions(): DrawerMenuAction[] {
   return ['RENAME', 'MOVE', 'EXPORT', 'DELETE'];
}
