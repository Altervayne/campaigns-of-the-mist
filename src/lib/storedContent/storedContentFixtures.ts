// -- Utils Imports --
import { CARD_TYPES, GAMES, filledCard, filledTracker } from '@/lib/character/componentShapeFixtures';
import { CREATABLE_REGISTRY } from '@/lib/creation/creatableRegistry';

/*
 * Test data for what stored content references: every known kind, in the shapes it has today and in those older
 * versions stored, with the hashes each one uses. Only tests import it.
 */

/** A piece of content and what reading it must find. */
export interface KnownContent {
   label: string;
   type: string;
   content: unknown;
   images?: string[];
   pdfFiles?: string[];
   keptFiles?: string[];
}

const without = (source: object, ...fields: string[]) => Object.fromEntries(Object.entries(source).filter(([key]) => !fields.includes(key)));

const cards = CARD_TYPES.flatMap((type) => GAMES.flatMap((game) => {
   if (type === 'LOADOUT_THEME' && game !== 'OTHERSCAPE') return [];
   return [{ type, game, card: filledCard(type, game) }];
}));
const portrait = (assetId: string | null) => ({ id: 'p', title: '', isFlipped: false, cardType: 'IMAGE_CARD', details: { game: 'NEUTRAL', assetId, fit: 'cover', width: 250, height: 600 } });
const trackers = (['STATUS', 'STORY_TAG', 'STORY_THEME'] as const).map((type) => ({ type, tracker: filledTracker(type) }));
const [status, storyTag, storyTheme] = trackers.map(({ tracker }) => tracker);
const journal = { id: 'j', title: 'Log', pages: [{ id: 'p1', text: '![](asset:0ff1ce0ff1ce)' }], bookmarks: [] };
const note = { id: 'n', title: 'Handout', body: '![a map](asset:aaaa1111) ![](asset:bbbb2222 "50%")', cover: { hash: 'cccc3333', width: 40, aspect: 1 } };
const pdf = { id: 'd', title: 'Rules', assetHash: 'pdf-bytes', coverAssetHash: 'pdf-cover', pageCount: 3 };
const table = { title: 'Loot', entries: [{ id: 'e', weight: 1, text: 'Gold' }] };
const sheet = { id: 'c', name: 'Hero', game: 'LEGENDS', cards: [cards[0].card, portrait('sheet-portrait')], journals: [journal], sheetLayout: [], trackers: { statuses: [status], storyTags: [storyTag], storyThemes: [storyTheme] } };

const image = { kind: 'image', assetId: 'baked', fit: 'cover' };
const style = { label: '', align: 'right', background: true };
const portal = (visual: unknown) => ({ kind: 'portal', target: { kind: 'external', href: 'https://x.y' }, style: { ...style, visual } });

/** Every kind of board item. `type` is the kind. */
export const KNOWN_BOARD_CONTENTS: KnownContent[] = [
   ...CREATABLE_REGISTRY.map(({ kind, makeContent }) => ({ label: `a new ${kind}`, type: kind, content: makeContent() })),
   { label: 'an image', type: 'image', content: image, images: ['baked'] },
   { label: 'a masked image', type: 'image', content: { ...image, sourceAssetId: 'original', stencilId: 'stencil' }, images: ['baked', 'original'] },
   { label: 'an older post-it', type: 'post-it', content: { kind: 'post-it', text: 'Hi' } },
   { label: 'an older journal', type: 'journal', content: { kind: 'journal', pages: ['Hi'] } },
   { label: 'a journal without a title', type: 'journal', content: { kind: 'journal', mode: 'copy', data: without(journal, 'title') } },
   { label: 'a note reference', type: 'note', content: { kind: 'note', mode: 'reference', noteId: 'n', lastKnown: note } },
   { label: 'a note copy', type: 'note', content: { kind: 'note', mode: 'copy', data: note }, images: ['aaaa1111', 'bbbb2222', 'cccc3333'] },
   { label: 'a threat', type: 'threat', content: { kind: 'threat' } },
   { label: 'a portrait copy', type: 'card', content: { kind: 'card', mode: 'copy', data: portrait('copied') }, images: ['copied'] },
   { label: 'a card reference', type: 'card', content: { kind: 'card', mode: 'reference', sourceDrawerItemId: 's', lastKnown: portrait('stale') } },
   { label: 'a card copied once its source was gone', type: 'card', content: { kind: 'card', mode: 'copy', sourceDrawerItemId: 's', data: null } },
   ...trackers.map(({ type, tracker }) => ({ label: `a ${type} copy`, type: 'tracker', content: { kind: 'tracker', mode: 'copy', data: tracker } })),
   { label: 'a tracker reference', type: 'tracker', content: { kind: 'tracker', mode: 'reference', sourceDrawerItemId: 's' } },
   { label: 'a tracker copied once its source was gone', type: 'tracker', content: { kind: 'tracker', mode: 'copy', data: null } },
   { label: 'a connection', type: 'connection', content: { kind: 'connection', from: 'a', to: 'b', style: { width: 2, color: '#fff' } } },
   { label: 'an older connection', type: 'connection', content: { kind: 'connection', from: 'a', to: 'b', style: { width: 2, color: '#fff', arrow: { type: 'full', direction: 'forward' } } } },
   { label: 'an older pin', type: 'pin', content: { kind: 'pin', color: '#fff' } },
   { label: 'a character', type: 'character', content: { kind: 'character', characterId: 'c', lastKnown: sheet } },
   { label: 'a portal with an icon', type: 'portal', content: portal({ kind: 'icon', icon: 'globe' }) },
   { label: 'a portal with a picture', type: 'portal', content: portal({ kind: 'image', assetId: 'poster', mode: 'poster', size: 1, background: true, aspect: 1 }), images: ['poster'] },
   { label: 'a portal with text only', type: 'portal', content: portal(null) },
   { label: 'a drawing', type: 'drawing', content: { kind: 'drawing', strokes: [], seq: 1 } },
];

/** A board holding every known item. */
export const KNOWN_BOARD = {
   id: 'b', name: 'Everything', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1,
   items: KNOWN_BOARD_CONTENTS.map(({ type, content }, index) => ({ id: `i${index}`, kind: type, x: 0, y: 0, width: 1, height: 1, z: index, content })),
};

/** Every type of drawer item. */
export const KNOWN_DRAWER_CONTENTS: KnownContent[] = [
   ...cards.map(({ type, game, card }) => ({ label: `a ${game} ${type}`, type, content: card })),
   { label: 'a card with a picture', type: 'CHALLENGE_CARD', content: { ...filledCard('CHALLENGE_CARD', 'LEGENDS'), details: { ...filledCard('CHALLENGE_CARD', 'LEGENDS').details, assetId: 'art' } }, images: ['art'] },
   { label: 'an older card with its order', type: 'CHARACTER_THEME', content: { ...filledCard('CHARACTER_THEME', 'LEGENDS'), order: 2 } },
   { label: 'a portrait', type: 'IMAGE_CARD', content: portrait('portrait'), images: ['portrait'] },
   { label: 'an empty portrait', type: 'IMAGE_CARD', content: portrait(null) },
   { label: 'an older portrait', type: 'IMAGE_CARD', content: { ...portrait('older-portrait'), details: { game: 'LEGENDS', assetId: 'older-portrait', fit: 'cover' } }, images: ['older-portrait'] },
   { label: 'a status', type: 'STATUS_TRACKER', content: status },
   { label: 'an older status with its game', type: 'STATUS_TRACKER', content: { ...status, game: 'LEGENDS' } },
   { label: 'a story tag', type: 'STORY_TAG_TRACKER', content: storyTag },
   { label: 'a story tag filed as a status', type: 'STATUS_TRACKER', content: storyTag },
   { label: 'a story theme', type: 'STORY_THEME_TRACKER', content: storyTheme },
   { label: 'a post-it', type: 'POST_IT', content: { id: 'x', text: '' } },
   { label: 'a journal', type: 'JOURNAL', content: journal },
   { label: 'an older journal', type: 'JOURNAL', content: without(journal, 'title', 'bookmarks') },
   { label: 'a note', type: 'NOTE', content: note, images: ['aaaa1111', 'bbbb2222', 'cccc3333'] },
   { label: 'a note without a cover', type: 'NOTE', content: { ...note, body: '', cover: undefined } },
   { label: 'a roll table', type: 'ROLL_TABLE', content: table },
   { label: 'a pdf', type: 'PDF', content: pdf, images: ['pdf-cover'], pdfFiles: ['pdf-bytes'] },
   { label: 'an older pdf', type: 'PDF', content: { ...without(pdf, 'coverAssetHash'), assetHash: 'older-bytes' }, pdfFiles: ['older-bytes'] },
   { label: 'a pdf awaiting its file', type: 'PDF', content: { ...pdf, assetHash: null, coverAssetHash: null } },
   { label: 'a file kept as is', type: 'KEPT_FILE', content: { sourceType: 'WORLD', sourceVersion: '9.0.0', payloadHash: 'kept-bytes', byteSize: 5, fileName: 'World.cotm' }, keptFiles: ['kept-bytes'] },
   { label: 'a map', type: 'MAP', content: { rootMapId: 'm' } },
   { label: 'a map that lost its pointer', type: 'MAP', content: {} },
   { label: 'a character', type: 'FULL_CHARACTER_SHEET', content: sheet, images: ['sheet-portrait'] },
   { label: 'an older character', type: 'FULL_CHARACTER_SHEET', content: { ...without(sheet, 'journals', 'sheetLayout'), trackers: { statuses: [{ ...status, game: 'LEGENDS' }], storyTags: [] } }, images: ['sheet-portrait'] },
   { label: 'a board', type: 'FULL_BOARD', content: KNOWN_BOARD, images: [...new Set(KNOWN_BOARD_CONTENTS.flatMap(({ images = [] }) => images))] },
   { label: 'an older board', type: 'FULL_BOARD', content: { id: 'b', name: 'Old', viewport: { x: 0, y: 0, zoom: 1 }, items: [] } },
];
