// -- Store Imports --
import { useTabManagerStore } from '@/lib/character/tabManagerStore';

// -- Repository Imports --
import { importBoard } from '@/lib/board/boardRepository';
import { importNote } from '@/lib/notes/noteRepository';
import { importPdf } from '@/lib/pdf/pdfRepository';

// -- Type Imports --
import type { DragEndDeps } from '@/hooks/character-sheet/dnd/dragEndDeps';
import type { Board, Note } from '@/lib/types/board';
import type { DrawerItem } from '@/lib/types/drawer';
import type { PdfDocument } from '@/lib/types/pdf';

type OpenTabActions = Pick<DragEndDeps, 'setActiveTab' | 'openBoardTab' | 'openNoteTab' | 'openPdfTab'>;

/**
 * Opens a dropped board, note or pdf in its tab. An already-open tab is only focused: importing again would
 * write the drawer copy over its unsaved edits. Otherwise the drawer copy is written to the working tables,
 * linked to the item, and opened. Returns `false` for any other item type.
 */
export function openDrawerItemTab(
   item: DrawerItem | undefined,
   { setActiveTab, openBoardTab, openNoteTab, openPdfTab }: OpenTabActions,
): boolean {
   if (item?.type !== 'FULL_BOARD' && item?.type !== 'NOTE' && item?.type !== 'PDF') return false;

   const { id } = item.content as Board | Note | PdfDocument;
   if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === id)) {
      setActiveTab(id);
   } else if (item.type === 'FULL_BOARD') {
      void importBoard({ ...(item.content as Board), drawerItemId: item.id }).then(() => openBoardTab(id));
   } else if (item.type === 'NOTE') {
      void importNote(item.content as Note, item.id).then(() => openNoteTab(id));
   } else {
      void importPdf(item.content as PdfDocument, item.id).then(() => openPdfTab(id));
   }
   return true;
}
