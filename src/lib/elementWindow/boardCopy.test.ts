// -- Library Imports --
import { describe, expect, it } from 'vitest';

import { boardCopyItemType, boardCopyName, boardCopySaveContent, isBoardCopyContent, soleBoardCopy } from './boardCopy';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { BoardItem, BoardItemContent } from '@/lib/types/board';

/*
 * Which board items open in a window (a card, tracker, journal or roll table copy, never a reference or any
 * other kind), what they are named and typed as, and which single selection counts.
 */

const t = ((key: string) => key) as unknown as TFunction;

const item = (id: string, content: BoardItemContent): BoardItem => ({ id, kind: content.kind as BoardItem['kind'], x: 0, y: 0, width: 10, height: 10, z: 0, content });

const status = { id: 't1', name: 'bleeding', trackerType: 'STATUS', tiers: [false, false, false, false, false, false] };
const trackerCopy = item('a', { kind: 'tracker', mode: 'copy', data: status });
const journalCopy = item('b', { kind: 'journal', mode: 'copy', data: { id: 'j', title: 'Ledger', pages: [], bookmarks: [] } });
const tableCopy = item('c', { kind: 'roll-table', title: 'Threats', entries: [] });
const reference = item('d', { kind: 'card', mode: 'reference', sourceDrawerItemId: 'x' });
const postIt = item('e', { kind: 'post-it', mode: 'copy', data: { id: 'p', text: 'hi' } });

describe('isBoardCopyContent', () => {
   it('accepts copies of the four window kinds only', () => {
      expect([trackerCopy, journalCopy, tableCopy].every((entry) => isBoardCopyContent(entry.content))).toBe(true);
      expect(isBoardCopyContent(reference.content)).toBe(false);
      expect(isBoardCopyContent(postIt.content)).toBe(false);
   });
});

describe('boardCopy naming and typing', () => {
   it('types and names each kind from its own content', () => {
      expect(boardCopyItemType(trackerCopy.content as never)).toBe('STATUS_TRACKER');
      expect(boardCopyItemType(journalCopy.content as never)).toBe('JOURNAL');
      expect(boardCopyItemType(tableCopy.content as never)).toBe('ROLL_TABLE');
      expect(boardCopyName(trackerCopy as never, t)).toBe('bleeding');
      expect(boardCopyName(journalCopy as never, t)).toBe('Ledger');
      expect(boardCopyName(tableCopy as never, t)).toBe('Threats');
   });

   it('saves a roll table without its board kind tag', () => {
      expect(boardCopySaveContent(tableCopy.content as never)).toEqual({ title: 'Threats', entries: [] });
      expect(boardCopySaveContent(trackerCopy.content as never)).toBe(status);
   });
});

describe('soleBoardCopy', () => {
   const items = { a: trackerCopy, d: reference };

   it('returns the one selected copy', () => {
      expect(soleBoardCopy(items, new Set(['a']))).toBe(trackerCopy);
   });

   it('returns null for no selection, several, a reference or a missing id', () => {
      expect(soleBoardCopy(items, new Set())).toBeNull();
      expect(soleBoardCopy(items, new Set(['a', 'd']))).toBeNull();
      expect(soleBoardCopy(items, new Set(['d']))).toBeNull();
      expect(soleBoardCopy(items, new Set(['zzz']))).toBeNull();
   });
});
