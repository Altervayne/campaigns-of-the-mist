// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { isLinkedCopyDirty, isUnlinkedCopyDirty } from './isWorkingCopyDirty';

// -- Type Imports --
import type { Board, BoardItem, BoardItemContent, Note } from '@/lib/types/board';
import type { Character } from '@/lib/types/character';

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
   id: 'c1', name: 'Hero', game: 'LEGENDS', version: '2.5.0', drawerItemId: 'item-1', cards: [], journals: [], sheetLayout: [],
   trackers: { statuses: [], storyTags: [], storyThemes: [] }, ...overrides,
});
const makeBoard = (overrides: Partial<Board> = {}): Board => ({
   id: 'b1', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: 'item-1', grid: { type: 'dots' }, nextLayerSeq: 1, items: [], ...overrides,
});
const makeNote = (overrides: Partial<Note> = {}): Note => ({ id: 'n1', title: 'Title', body: 'Body', ...overrides });

const makeItem = (id: string, content: BoardItemContent, overrides: Partial<BoardItem> = {}): BoardItem => ({
   id, kind: content.kind, x: 0, y: 0, width: 100, height: 100, z: 0, content, ...overrides,
});
const pin = (id: string, z: number): BoardItem => makeItem(id, { kind: 'pin', color: '#ffffff' }, { z });

const boardDiffers = (working: Partial<Board>, saved: Partial<Board>) => isLinkedCopyDirty({ kind: 'board', data: makeBoard(working) }, makeBoard(saved));
/** Compares one board item against its saved form. */
const itemDiffers = (working: BoardItem, saved: BoardItem) => boardDiffers({ items: [working] }, { items: [saved] });
const contentDiffers = (working: BoardItemContent, saved: BoardItemContent) => itemDiffers(makeItem('i', working), makeItem('i', saved));

describe('unlinked copies', () => {
   it('are clean only while untouched', () => {
      expect(isUnlinkedCopyDirty({ kind: 'note', data: makeNote({ title: '', body: '' }) })).toBe(false);
      expect(isUnlinkedCopyDirty({ kind: 'note', data: makeNote({ title: '', body: 'x' }) })).toBe(true);
      expect(isUnlinkedCopyDirty({ kind: 'note', data: makeNote({ title: '', body: '', cover: { hash: 'h', width: 30, aspect: 1 } }) })).toBe(true);

      expect(isUnlinkedCopyDirty({ kind: 'board', data: makeBoard({ name: 'New Board', viewport: { x: 9, y: 9, zoom: 2 } }) })).toBe(false);
      expect(isUnlinkedCopyDirty({ kind: 'board', data: makeBoard({ name: 'Renamed' }) })).toBe(true);
      expect(isUnlinkedCopyDirty({ kind: 'board', data: makeBoard({ name: 'New Board', grid: { type: 'hex' } }) })).toBe(true);
      expect(isUnlinkedCopyDirty({ kind: 'board', data: makeBoard({ name: 'New Board', items: [pin('a', 0)] }) })).toBe(true);
   });

   it('are always dirty for a character, which was never saved', () => {
      expect(isUnlinkedCopyDirty({ kind: 'character', data: makeCharacter() })).toBe(true);
   });
});

describe('linked copies', () => {
   it('are dirty when the saved item is missing', () => {
      expect(isLinkedCopyDirty({ kind: 'note', data: makeNote() }, undefined)).toBe(true);
      expect(isLinkedCopyDirty({ kind: 'board', data: makeBoard() }, undefined)).toBe(true);
      expect(isLinkedCopyDirty({ kind: 'character', data: makeCharacter() }, undefined)).toBe(true);
   });

   it('compare a note by title, body, and cover', () => {
      expect(isLinkedCopyDirty({ kind: 'note', data: makeNote({ cover: undefined }) }, makeNote())).toBe(false);
      expect(isLinkedCopyDirty({ kind: 'note', data: makeNote({ body: 'Edited' }) }, makeNote())).toBe(true);
      expect(isLinkedCopyDirty({ kind: 'note', data: makeNote({ cover: { hash: 'h', width: 30, aspect: 1 } }) }, makeNote())).toBe(true);
   });
});

describe('characters', () => {
   const dirty = (working: Partial<Character>, saved: Partial<Character>) => isLinkedCopyDirty({ kind: 'character', data: makeCharacter(working) }, makeCharacter(saved));

   it('ignore the version stamp and the drawer link', () => {
      expect(dirty({ version: '2.5.1' }, { version: '1.3.0', drawerItemId: undefined })).toBe(false);
   });

   it('see a content edit', () => {
      expect(dirty({ name: 'Edited' }, {})).toBe(true);
   });

   it('stay clean against an item saved by an older version, and mutate neither side', () => {
      // A 1.0 sheet: bland backpack tags, card order, tracker game, and no journals, manifest, or story themes.
      const legacy = {
         id: 'c1', name: 'Hero', game: 'LEGENDS', version: '1.0.0',
         cards: [{ id: 'card', cardType: 'CHARACTER_CARD', title: 'Hero Card', order: 0, isFlipped: false, details: { game: 'LEGENDS', characterName: 'Hero', backpack: [{ id: 't', name: 'Rope' }] } }],
         trackers: { statuses: [{ id: 's', name: 'Hurt', game: 'LEGENDS', tiers: [], trackerType: 'STATUS' }], storyTags: [] },
      };
      const upgraded: Character = {
         ...makeCharacter(),
         cards: [{ id: 'card', cardType: 'CHARACTER_CARD', title: 'Hero Card', isFlipped: false, details: { game: 'LEGENDS', characterName: 'Hero', backpack: [{ id: 't', name: 'Rope', isActive: false, isScratched: false }] } }],
         sheetLayout: [{ kind: 'card', id: 'card' }],
         trackers: { statuses: [{ id: 's', name: 'Hurt', tiers: [], trackerType: 'STATUS' }], storyTags: [], storyThemes: [] },
      } as unknown as Character;
      const before = structuredClone(legacy);

      expect(isLinkedCopyDirty({ kind: 'character', data: upgraded }, legacy)).toBe(false);
      expect(isLinkedCopyDirty({ kind: 'character', data: { ...upgraded, name: 'Edited' } }, legacy)).toBe(true);
      expect(legacy).toEqual(before);
   });
});

describe('boards', () => {
   it('ignore the camera, the layer counter, the link, and a missing grid', () => {
      expect(boardDiffers({ viewport: { x: 5, y: 5, zoom: 2 }, nextLayerSeq: 4 }, { grid: undefined, drawerItemId: null })).toBe(false);
   });

   it('see a rename, a backdrop, a grid, and an added or removed item', () => {
      expect(boardDiffers({ name: 'Edited' }, {})).toBe(true);
      expect(boardDiffers({ background: { color: '#111111' } }, {})).toBe(true);
      expect(boardDiffers({ grid: { type: 'hex' } }, {})).toBe(true);
      expect(boardDiffers({ items: [pin('a', 0)] }, {})).toBe(true);
      expect(boardDiffers({}, { items: [pin('a', 0)] })).toBe(true);
   });

   it('ignore the stored z repair but see a reorder', () => {
      expect(boardDiffers({ items: [pin('a', 0), pin('b', 1)] }, { items: [pin('b', 40), pin('a', 7)] })).toBe(false);
      expect(boardDiffers({ items: [pin('a', 1), pin('b', 0)] }, { items: [pin('b', 40), pin('a', 7)] })).toBe(true);
   });

   it('ignore box axes measured from content but see a move or a real resize', () => {
      const label = makeItem('t', { kind: 'text', text: 'Hi', style: { color: null, fontFamily: 'sans', size: 12, weight: 'normal', italic: false, underline: false, align: 'left' } });
      expect(itemDiffers({ ...label, width: 40, height: 12 }, label)).toBe(false);
      expect(itemDiffers({ ...label, x: 1 }, label)).toBe(true);

      const dice = makeItem('d', { kind: 'dice-tray', dice: [], modifiers: [] });
      expect(itemDiffers({ ...dice, height: 300 }, dice)).toBe(false);
      expect(itemDiffers({ ...dice, width: 300 }, dice)).toBe(true);

      expect(itemDiffers({ ...pin('p', 0), width: 300 }, pin('p', 0))).toBe(true);
   });

   it('ignore settled rolls and the table display default', () => {
      const entries = [{ id: 'e', weight: 1, text: 'A' }];
      const rolled = { id: 'r', entryId: 'e', text: 'A' };
      expect(contentDiffers({ kind: 'roll-table', title: 'T', entries, display: 'range', lastRoll: rolled, history: [rolled] }, { kind: 'roll-table', title: 'T', entries })).toBe(false);
      expect(contentDiffers({ kind: 'roll-table', title: 'T2', entries }, { kind: 'roll-table', title: 'T', entries })).toBe(true);
      expect(contentDiffers({ kind: 'dice-tray', dice: [], modifiers: [], lastRoll: { faces: {}, modifiers: [], total: 0 }, history: [] }, { kind: 'dice-tray', dice: [], modifiers: [] })).toBe(false);
   });

   it('ignore last-known reads and adopted drawer links but see a converted or re-pointed item', () => {
      const reference: BoardItemContent = { kind: 'note', mode: 'reference', noteId: 'n1' };
      expect(contentDiffers({ ...reference, sourceDrawerItemId: 'x', lastKnown: makeNote() }, reference)).toBe(false);
      expect(contentDiffers({ ...reference, noteId: 'n2' }, reference)).toBe(true);
      expect(contentDiffers({ kind: 'note', mode: 'copy', data: makeNote() }, reference)).toBe(true);

      const postIt: BoardItemContent = { kind: 'post-it', mode: 'copy', data: { id: 'p', text: 'A' } };
      expect(contentDiffers({ ...postIt, sourceDrawerItemId: 'x' }, postIt)).toBe(false);
      expect(contentDiffers({ ...postIt, data: { id: 'p', text: 'B' } }, postIt)).toBe(true);

      const card: BoardItemContent = { kind: 'card', mode: 'reference', sourceDrawerItemId: 'x' };
      expect(contentDiffers({ ...card, lastKnown: {} }, card)).toBe(false);
      expect(contentDiffers({ ...card, sourceDrawerItemId: 'y' }, card)).toBe(true);

      const portal: BoardItemContent = { kind: 'portal', target: { kind: 'external', href: 'https://a.test' }, style: { visual: null, label: '', align: 'top', background: true } };
      expect(contentDiffers({ ...portal, lastKnownName: 'A' }, portal)).toBe(false);
      expect(contentDiffers({ ...portal, target: { kind: 'external', href: 'https://b.test' } }, portal)).toBe(true);
   });

   it('stay clean against a connection saved before path types and positional markers', () => {
      const arrow = { type: 'full', direction: 'forward' } as const;
      const legacy = { kind: 'connection', from: 'a', to: 'b', style: { width: 3, color: '#000000', arrow } } as unknown as BoardItemContent;
      expect(contentDiffers({ kind: 'connection', from: 'a', to: 'b', style: { width: 3, color: '#000000', pathType: 'straight', markers: { middle: arrow } } }, legacy)).toBe(false);
      expect(contentDiffers({ kind: 'connection', from: 'a', to: 'b', style: { width: 5, color: '#000000', pathType: 'straight', markers: { middle: arrow } } }, legacy)).toBe(true);
   });
});
