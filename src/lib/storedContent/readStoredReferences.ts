// -- Local Imports --
import { listAllBoardItems, listBoards } from '@/lib/board/boardRepository';
import { listCharacters } from '@/lib/character/characterRepository';
import { listAllItems } from '@/lib/drawer/drawerRepository';
import { listAllNotes } from '@/lib/notes/noteRepository';
import { listAllPdfs } from '@/lib/pdf/listAllPdfs';
import { emptyStoredReferences, readDrawerContent, readStoredBoardItem } from './classifyStoredContent';

// -- Type Imports --
import type { StoredReferences } from './classifyStoredContent';

/**
 * Reads what everything the user made references: the drawer, the boards, and the open characters, notes and
 * pdfs, which the drawer may not hold yet. Every sweep starts from it, so they all agree on what cannot be read.
 */
export async function readStoredReferences(): Promise<StoredReferences> {
   const [items, boards, boardItems, characters, notes, pdfs] = await Promise.all([
      listAllItems(),
      listBoards(),
      listAllBoardItems(),
      listCharacters(),
      listAllNotes(),
      listAllPdfs(),
   ]);
   const references = emptyStoredReferences();

   for (const { id, name, type, content } of items) readDrawerContent(type, content, references, { path: id, name });

   // What is open and saved is stored twice. Both go by the id of the drawer item, so a piece counts once.
   const boardsById = new Map(boards.map((board) => [board.id, board]));
   for (const item of boardItems) {
      const board = boardsById.get(item.boardId);
      readStoredBoardItem(item, references, { path: `${board?.drawerItemId ?? item.boardId}/${item.id}`, name: board?.name ?? '' });
   }
   for (const { id, name, drawerItemId, character } of characters) {
      readDrawerContent('FULL_CHARACTER_SHEET', character, references, { path: drawerItemId ?? id, name });
   }
   for (const note of notes) readDrawerContent('NOTE', note, references, { path: note.id, name: note.title });
   for (const pdf of pdfs) readDrawerContent('PDF', pdf, references, { path: pdf.id, name: pdf.title });

   return references;
}
