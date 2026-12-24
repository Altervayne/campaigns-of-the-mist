// -- Store Imports --
import { useTabManagerStore } from '@/lib/character/tabManagerStore';

// -- Feature Imports --
import { FEATURE_DRAWER } from '@/features/drawer';
import { hasItemFeature } from '@/features/itemFeature';

// -- Repository Imports --
import { importBoard } from '@/lib/board/boardRepository';
import { importNote } from '@/lib/notes/noteRepository';

// -- Type Imports --
import type { DragEndDeps } from '@/hooks/character-sheet/dnd/dragEndDeps';
import type { Board, Note } from '@/lib/types/board';
import type { DrawerItem, MapReferenceContent } from '@/lib/types/drawer';
import type { PdfDocument } from '@/lib/types/pdf';

type OpenTabActions = Pick<DragEndDeps, 'setActiveTab' | 'openBoardTab' | 'openNoteTab' | 'openPdfTab' | 'openMapTab'>;

/**
 * Opens a dropped board, note, pdf or map in its tab. An already-open tab is only focused: importing again would
 * write the drawer copy over its unsaved edits. Otherwise the drawer copy is written to the working tables,
 * linked to the item, and opened. A map item is a REFERENCE (`content = { rootMapId }`), so it opens directly.
 * Returns `false`, doing nothing, for any other item type and for one whose feature this build does not have.
 */
export function openDrawerItemTab(
   item: DrawerItem | undefined,
   { setActiveTab, openBoardTab, openNoteTab, openPdfTab, openMapTab }: OpenTabActions,
): boolean {
   if (!item || !hasItemFeature(item.type)) return false;
   if (item.type === 'MAP') {
      void openMapTab((item.content as MapReferenceContent).rootMapId);
      return true;
   }
   if (item.type !== 'FULL_BOARD' && item.type !== 'NOTE' && item.type !== 'PDF') return false;

   const { id } = item.content as Board | Note | PdfDocument;
   if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === id)) {
      setActiveTab(id);
   } else if (item.type === 'FULL_BOARD') {
      void importBoard({ ...(item.content as Board), drawerItemId: item.id }).then(() => openBoardTab(id));
   } else if (item.type === 'NOTE') {
      void importNote(item.content as Note, item.id).then(() => openNoteTab(id));
   } else {
      void FEATURE_DRAWER.restorePdf?.(item.content as PdfDocument, item.id).then(() => openPdfTab(id));
   }
   return true;
}
