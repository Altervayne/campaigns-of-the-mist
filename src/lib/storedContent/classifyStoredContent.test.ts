// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { withValue } from '@/lib/character/componentShapeFixtures';
import { emptyStoredReferences, readDrawerContent, readStoredBoardItem } from './classifyStoredContent';
import { KNOWN_BOARD, KNOWN_BOARD_CONTENTS, KNOWN_DRAWER_CONTENTS } from './storedContentFixtures';

/* What is read from each kind of stored content, and what is owned up to as unreadable. */

const PIECE = { path: 'root', name: 'Item' };
const read = (type: string, content: unknown) => {
   const into = emptyStoredReferences();
   readDrawerContent(type, content, into, PIECE);
   return into;
};
const readOnBoard = (content: unknown, kind: unknown = (content as { kind?: unknown } | null)?.kind) => {
   const into = emptyStoredReferences();
   readStoredBoardItem({ id: 'i', kind, content }, into, PIECE);
   return into;
};
const known = (label: string) => [...KNOWN_DRAWER_CONTENTS, ...KNOWN_BOARD_CONTENTS].find((entry) => entry.label === label)!.content;

describe('known content', () => {
   it.each(KNOWN_DRAWER_CONTENTS)('reads $label from the drawer', ({ type, content, images = [], pdfFiles = [], keptFiles = [] }) => {
      expect(read(type, content)).toEqual({ images: new Set(images), pdfFiles: new Set(pdfFiles), keptFiles: new Set(keptFiles), anyStore: new Set(), unreadable: new Map() });
   });

   it.each(KNOWN_BOARD_CONTENTS)('reads $label from a board', ({ content, images = [] }) => {
      expect(readOnBoard(content)).toEqual({ images: new Set(images), pdfFiles: new Set(), keptFiles: new Set(), anyStore: new Set(), unreadable: new Map() });
   });

   it('goes by its own references, whatever `assetRefs` says', () => {
      expect(read('IMAGE_CARD', { ...(known('a portrait') as object), assetRefs: ['other'] })).toMatchObject({ images: new Set(['portrait']), anyStore: new Set() });
   });
});

/** Content of a declared kind that does not hold what that kind needs. */
const UNREADABLE: [string, string, unknown][] = [
   ['an unknown type', 'CLOCK', { id: 'x', text: 'Hi' }],
   ['a type named like an object member', 'constructor', {}],
   ['a type that is never an item', 'FOLDER', { items: [], folders: [] }],
   ['no type', undefined as unknown as string, { id: 'x', body: '' }],
   ['nothing', 'NOTE', null],
   ['a list', 'JOURNAL', []],
   ['a card without details', 'CHARACTER_CARD', withValue(known('a portrait'), 'details', null)],
   ['a card of an unknown type', 'CHARACTER_CARD', withValue(known('a portrait'), 'cardType', 'CLOCK_CARD')],
   ['a card typed as a tracker', 'CHARACTER_CARD', withValue(known('a portrait'), 'cardType', 'STATUS_TRACKER')],
   ['a picture that is not a hash', 'IMAGE_CARD', withValue(known('a portrait'), 'details.assetId', { hash: 'x' })],
   ['a tracker without a type', 'STATUS_TRACKER', withValue(known('a status'), 'trackerType')],
   ['a tracker of an unknown type', 'STATUS_TRACKER', withValue(known('a status'), 'trackerType', 'CLOCK')],
   ['a post-it without text', 'POST_IT', { id: 'x' }],
   ['a journal without pages', 'JOURNAL', { id: 'x', title: '' }],
   ['a note without a body', 'NOTE', withValue(known('a note'), 'body')],
   ['a note with a damaged cover', 'NOTE', withValue(known('a note'), 'cover', { width: 40 })],
   ['a journal filed as a note', 'NOTE', known('a journal')],
   ['a roll table without entries', 'ROLL_TABLE', { title: '' }],
   ['a pdf without its hash', 'PDF', withValue(known('a pdf'), 'assetHash')],
   ['a kept file without its hash', 'KEPT_FILE', withValue(known('a file kept as is'), 'payloadHash')],
   ['a map holding something else', 'MAP', { opaque: true }],
   ['a character without cards', 'FULL_CHARACTER_SHEET', withValue(known('a character'), 'cards')],
   ['a board without items', 'FULL_BOARD', withValue(KNOWN_BOARD, 'items')],
];

const UNREADABLE_ON_BOARD: [string, unknown][] = [
   ['an unknown kind', { kind: 'clock' }],
   ['no kind', { text: 'Hi' }],
   ['nothing', null],
   ['an image without its field', { kind: 'image', fit: 'cover' }],
   ['a note in an unknown mode', { kind: 'note', mode: 'mirror', data: known('a note') }],
   ['a card copy without data', { kind: 'card', mode: 'copy' }],
   ['a post-it without text', { kind: 'post-it' }],
   ['a portal without a style', { kind: 'portal' }],
   ['a portal with an unknown visual', { kind: 'portal', style: { visual: { kind: 'video' } } }],
   ['a portal without its picture', { kind: 'portal', style: { visual: { kind: 'image' } } }],
   ['a threat that holds something', { kind: 'threat', portrait: 'x' }],
];

describe('content that cannot be read', () => {
   it.each(UNREADABLE)('owns up to %s in the drawer', (_label, type, content) => {
      expect([...read(type, content).unreadable]).toEqual([['root', 'Item']]);
   });

   it.each(UNREADABLE_ON_BOARD)('owns up to %s on a board', (_label, content) => {
      expect([...readOnBoard(content).unreadable.values()]).toEqual(['Item']);
   });

   it('does not trust a board item whose two kinds differ', () => {
      expect(readOnBoard(known('a threat'), 'clock').unreadable.size).toBe(1);
      expect(readOnBoard(known('a threat'), undefined).unreadable.size).toBe(0);
   });

   it.each(UNREADABLE.filter(([, , content]) => content && !Array.isArray(content)))('takes the files %s names', (_label, type, content) => {
      const { anyStore, unreadable } = read(type, { ...(content as object), assetRefs: ['a', 'b'] });
      expect([...anyStore]).toEqual(['a', 'b']);
      expect(unreadable.size).toBe(0);
   });

   it.each([['none at all', undefined], ['a string', 'a'], ['an empty hash', ['a', '']], ['a number', ['a', 1]], ['an object', { 0: 'a' }]])('takes %s for no answer', (_label, assetRefs) => {
      const { anyStore, unreadable } = read('CLOCK', { assetRefs });
      expect(anyStore.size).toBe(0);
      expect(unreadable.size).toBe(1);
   });

   it('takes an empty list for an answer: it uses no file', () => {
      expect(read('CLOCK', { assetRefs: [] })).toEqual(emptyStoredReferences());
   });

   it('finds it inside a character, a saved board and an embedded copy, and still reads the rest', () => {
      const portrait = known('a portrait');
      const clock = { id: 'k', cardType: 'CLOCK_CARD' };
      const character = { id: 'c', cards: [portrait, clock, null], trackers: { statuses: [], clocks: [{ id: 't', trackerType: 'CLOCK' }] } };
      const fromCharacter = read('FULL_CHARACTER_SHEET', character);
      expect([...fromCharacter.images]).toEqual(['portrait']);
      expect([...fromCharacter.unreadable.keys()]).toEqual(['root/k', 'root/2', 'root/t']);

      const items = [
         { id: 'a', kind: 'clock', content: { kind: 'clock' } },
         { id: 'b', kind: 'clock', content: { kind: 'clock', assetRefs: ['named'] } },
         { id: 'c', kind: 'card', content: { kind: 'card', mode: 'copy', data: clock } },
         { id: 'd', kind: 'image', content: { kind: 'image', assetId: 'kept' } },
         null,
      ];
      const fromBoard = read('FULL_BOARD', { items });
      expect([...fromBoard.images]).toEqual(['kept']);
      expect([...fromBoard.anyStore]).toEqual(['named']);
      expect([...fromBoard.unreadable.keys()]).toEqual(['root/a', 'root/c', 'root/4']);
   });
});
