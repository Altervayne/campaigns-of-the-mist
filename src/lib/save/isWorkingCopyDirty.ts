// -- Utils Imports --
import { harmonizeData } from '@/lib/harmonization';
import { DEFAULT_BOARD_GRID, DEFAULT_BOARD_NAME } from '@/lib/board/boardRecords';
import { DEFAULT_PIN_STYLE } from '@/lib/board/pinStyles';
import { normalizeConnectionStyle } from '@/lib/board/boardConnections';
import { repairBoardZ } from '@/lib/board/boardTree';
import { isFitBoth, isFitContent, isFitWidth, isMinHeight } from '@/lib/board/measuredKinds';
import { normalizeRollTableContent } from '@/lib/rolltable/rollTableDisplay';

// -- Type Imports --
import type { Board, BoardItem, BoardItemContent, Note } from '@/lib/types/board';
import type { Character } from '@/lib/types/character';

/*
 * Whether a working copy holds work its drawer item does not. The unsaved flag is not stored, so it is derived
 * from content whenever a copy is read back. Pure: the caller reads both sides.
 *
 * Both sides go through the same normalization, so an item written by an older version compares equal to its
 * upgraded working copy. Whatever the app writes without a user edit is left out of the comparison: a false
 * "unsaved" teaches people to dismiss the warning.
 */

/** A working copy with its kind. */
export type WorkingCopy =
   | { kind: 'character'; data: Character }
   | { kind: 'board'; data: Board }
   | { kind: 'note'; data: Note };

/** Structural equality: key order is irrelevant and an `undefined` field equals an absent one. */
function sameValue(a: unknown, b: unknown): boolean {
   if (a === b || Object.is(a, b)) return true;
   if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
   if (Array.isArray(a) || Array.isArray(b)) {
      return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((entry, index) => sameValue(entry, b[index]));
   }
   const left = a as Record<string, unknown>;
   const right = b as Record<string, unknown>;
   return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) => sameValue(left[key], right[key]));
}

/** The character without its identity, drawer link, and version stamp. */
function comparableCharacter(character: Character): unknown {
   // The harmonizer stamps the version on its input, so it works on a clone.
   const harmonized = harmonizeData(structuredClone(character), 'FULL_CHARACTER_SHEET');
   return { ...harmonized, id: undefined, drawerItemId: undefined, version: undefined };
}

/** An item's content without its caches: last-known reads, settled rolls, and adopted drawer links. */
function comparableContent(content: BoardItemContent): unknown {
   switch (content.kind) {
      case 'connection':
         return { ...content, style: normalizeConnectionStyle(content.style) };
      case 'pin':
         // Loading a board fills in the style an older pin lacks.
         return { ...content, style: content.style ?? DEFAULT_PIN_STYLE };
      case 'dice-tray':
         return { ...content, lastRoll: undefined, history: undefined };
      case 'roll-table':
         return { ...normalizeRollTableContent(content), lastRoll: undefined, history: undefined };
      case 'portal':
         return { ...content, lastKnownName: undefined };
      case 'card':
      case 'tracker':
         // A reference renders from its source, so there the link is the content.
         return content.mode === 'reference' ? { ...content, lastKnown: undefined } : { ...content, sourceDrawerItemId: undefined };
      case 'note':
      case 'character':
         return { ...content, lastKnown: undefined, sourceDrawerItemId: undefined };
      case 'post-it':
      case 'journal':
         return { ...content, sourceDrawerItemId: undefined };
      default:
         return content;
   }
}

/** An item without the box axes measured from its content. A connection carries no paint rank. */
function comparableItem(item: BoardItem): unknown {
   const { kind } = item;
   return {
      ...item,
      z: kind === 'connection' ? undefined : item.z,
      width: isFitWidth(kind) || isFitBoth(kind) ? undefined : item.width,
      height: isMinHeight(kind) || isFitContent(kind) || isFitBoth(kind) ? undefined : item.height,
      content: comparableContent(item.content),
   };
}

/** The board's name, backdrop, and items. The camera and the layer-name counter are not edits. */
function comparableBoard(board: Board): unknown {
   const harmonized = harmonizeData(structuredClone(board), 'FULL_BOARD');
   const { items } = repairBoardZ(Object.fromEntries(harmonized.items.map((item) => [item.id, item])));
   return {
      name: harmonized.name,
      grid: harmonized.grid ?? DEFAULT_BOARD_GRID,
      background: harmonized.background,
      items: Object.fromEntries(Object.values(items).map((item) => [item.id, comparableItem(item)])),
   };
}

function comparableNote(note: Note): unknown {
   return { title: note.title, body: note.body, cover: note.cover };
}

/** A never-saved copy that still holds nothing: closing it loses nothing. A character always holds its starting card. */
function isUntouched(copy: WorkingCopy): boolean {
   switch (copy.kind) {
      case 'character':
         return false;
      case 'board':
         return sameValue(comparableBoard(copy.data), { name: DEFAULT_BOARD_NAME, grid: DEFAULT_BOARD_GRID, items: {} });
      case 'note':
         return sameValue(comparableNote(copy.data), { title: '', body: '' });
   }
}

/** Dirty unless the copy was never touched. For a copy with no drawer link. */
export function isUnlinkedCopyDirty(copy: WorkingCopy): boolean {
   return !isUntouched(copy);
}

/** Dirty when the linked drawer item's content is missing or differs by a user edit. */
export function isLinkedCopyDirty(copy: WorkingCopy, savedContent: unknown): boolean {
   if (!savedContent) return true;
   switch (copy.kind) {
      case 'character':
         return !sameValue(comparableCharacter(copy.data), comparableCharacter(savedContent as Character));
      case 'board':
         return !sameValue(comparableBoard(copy.data), comparableBoard(savedContent as Board));
      case 'note':
         return !sameValue(comparableNote(copy.data), comparableNote(savedContent as Note));
   }
}
