// @vitest-environment jsdom

// -- Testing Imports --
import { describe, expect, it } from 'vitest';

// -- Hook Imports --
import { buildDragIdentity } from '@/hooks/character-sheet/buildDragIdentity';
import { exportHandleFor } from '@/hooks/character-sheet/useCharacterSheetExport';
import { applyMentionToCharacter } from '@/hooks/character-sheet/useSheetMentionCreate';

// -- Store Imports --
import { createCharacterStore } from '@/lib/stores/characterStore';
import { createEmbedSync, embedGame, seedCharacter } from '@/lib/board/useEmbedCharacterStore';

// -- Utils Imports --
import { saveBoardItemAsToDrawer } from '@/lib/board/boardItemSaveBack';
import { characterPortraitAssetId, condensedThemeRows, rowCardTypeClass, trackerCounts } from '@/lib/board/characterOverview';
import { embeddedSpecForComponent } from '@/lib/board/embedDrawerItem';
import { reIdBoardAggregate } from '@/lib/board/reIdBoardAggregate';
import { cardHeaderTintClass } from '@/lib/elementWindow/drawerEmbedKind';
import { liveElementFootprint } from '@/lib/elementWindow/elementWindowSize';
import { liveElementItemType, liveElementName, liveElementTargets } from '@/lib/elementWindow/liveElement';
import { harmonizeData } from '@/lib/harmonization';
import { drawerItemCardTypeClass } from '@/lib/theme/drawerItemCardTypeClass';
import { mapItemToStorableInfo } from '@/lib/utils/dnd';
import { collectAssetIdsFromContent, generateExportFilename } from '@/lib/utils/export-import';
import { reIdCharacterAggregate } from './reIdCharacterAggregate';
import { CARD_TYPES, GAMES, filledCard, filledTracker, pathsOf, withValue } from './componentShapeFixtures';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { Board } from '@/lib/types/board';
import type { Card, Character, StatusTracker, StoryTagTracker, StoryThemeTracker, Tracker } from '@/lib/types/character';
import type { GameSystem } from '@/lib/types/common';

const t = ((key: string) => key) as unknown as TFunction;

function characterWith(item: Card | Tracker, game: GameSystem): Character {
   const only = <T extends Tracker>(trackerType: T['trackerType']) => ('trackerType' in item && item.trackerType === trackerType ? [item as T] : []);
   const isCard = 'cardType' in item;
   return {
      id: 'c', name: 'Hero', game, journals: [], cards: isCard ? [item] : [], sheetLayout: isCard ? [{ kind: 'card', id: item.id }] : [],
      trackers: { statuses: only<StatusTracker>('STATUS'), storyTags: only<StoryTagTracker>('STORY_TAG'), storyThemes: only<StoryThemeTracker>('STORY_THEME') },
   };
}

function boardWith(item: Card | Tracker): Board {
   const content = 'cardType' in item ? { kind: 'card', mode: 'copy', data: item } : { kind: 'tracker', mode: 'copy', data: item };
   return { id: 'b', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1, items: [{ id: 'i', kind: content.kind, x: 0, y: 0, width: 10, height: 10, z: 1, content }] } as unknown as Board;
}

function storeWith(item: Card | Tracker, game: GameSystem): CharacterStore {
   const store = createCharacterStore();
   store.setState({ character: characterWith(item, game) });
   return store;
}

/** Everything the app does with a card or tracker outside its own component. */
const PATHS: Record<string, (item: Card | Tracker, game: GameSystem) => unknown> = {
   'harmonizing the character': (item, game) => harmonizeData(characterWith(item, game), 'FULL_CHARACTER_SHEET'),
   'harmonizing the item': (item) => harmonizeData(structuredClone(item), liveElementItemType(item)),
   'saving it to the drawer': (item) => mapItemToStorableInfo(item),
   'naming its file': (item, game) => generateExportFilename(game, liveElementItemType(item), exportHandleFor(item, '')),
   'dragging it': (item) => buildDragIdentity({ kind: 'sheet-item', active: { id: item.id } as never, sheetItem: item, untitledLabel: '' }),
   'exporting it': (item) => collectAssetIdsFromContent(item),
   'exporting its character': (item, game) => collectAssetIdsFromContent(characterWith(item, game)),
   'exporting its board': (item) => collectAssetIdsFromContent(boardWith(item)),
   'copying its character': (item, game) => reIdCharacterAggregate(characterWith(item, game)),
   'copying its board': (item) => reIdBoardAggregate(boardWith(item)),
   'naming it': (item) => { if (typeof liveElementName(item, t) !== 'string') throw new Error('not a string'); },
   'listing it': (item, game) => liveElementTargets(characterWith(item, game)),
   'sizing its window': (item) => liveElementFootprint(item),
   'tinting its window': (item) => ('cardType' in item ? cardHeaderTintClass(item) : null),
   'tinting its drawer badge': (item, game) => drawerItemCardTypeClass(liveElementItemType(item), game, item),
   'the character overview': (item, game) => {
      const character = characterWith(item, game);
      condensedThemeRows(character).forEach((row) => rowCardTypeClass(game, row));
      characterPortraitAssetId(character);
      trackerCounts(character);
   },
   'dropping it on a board': (item) => embeddedSpecForComponent(item),
   'saving a board copy to the drawer': (item) => saveBoardItemAsToDrawer(item),
   'hosting it on a board': (item) => {
      embedGame(item);
      const slot = 'cardType' in item ? 'cards' : item.trackerType === 'STATUS' ? 'statuses' : item.trackerType === 'STORY_TAG' ? 'storyTags' : 'storyThemes';
      const store = createCharacterStore();
      store.setState({ character: seedCharacter(slot, item) });
      createEmbedSync(store, slot, item, () => {}).dispose();
   },
   'renaming its character': (item, game) => storeWith(item, game).getState().actions.updateCharacterName('New'),
   'adding a card beside it': (item, game) => storeWith(item, game).getState().actions.addPortrait(),
   'importing a card beside it': (item, game) => storeWith(item, game).getState().actions.addImportedCard(filledCard('CHARACTER_THEME', 'LEGENDS')),
   'deleting a card beside it': (item, game) => storeWith(item, game).getState().actions.deleteCard('other'),
   'flipping it': (item, game) => storeWith(item, game).getState().actions.flipCard(item.id),
   'a mention tapped beside it': (item, game) => {
      const { character, actions } = storeWith(item, game).getState();
      applyMentionToCharacter({ type: 'status', name: 'Burning', tier: 1, raw: '' } as never, character!.trackers, actions);
      applyMentionToCharacter({ type: 'tag', name: 'Burning', raw: '' } as never, character!.trackers, actions);
   },
};

const ITEMS: { name: string; item: Card | Tracker; game: GameSystem }[] = [
   ...GAMES.flatMap((game) => CARD_TYPES
      .filter((type) => type !== 'LOADOUT_THEME' || game === 'OTHERSCAPE')
      .map((type) => ({ name: `${type} of ${game}`, item: filledCard(type, game), game }))),
   {
      name: 'IMAGE_CARD', game: 'LEGENDS',
      item: { id: 'p', title: 'Portrait', isFlipped: false, cardType: 'IMAGE_CARD', details: { game: 'NEUTRAL', assetId: null, fit: 'cover', width: 250, height: 250 } } as Card,
   },
   ...(['STATUS', 'STORY_TAG', 'STORY_THEME'] as const).map((type) => ({ name: type, item: filledTracker(type), game: 'LEGENDS' as const })),
];

/** The fields that make it a card or tracker at all, which every path keys on. */
const IDENTITY = new Set(['id', 'cardType', 'trackerType']);

describe('a card or tracker damaged in any one field', () => {
   it.each(Object.entries(PATHS))('survives %s', (_path, run) => {
      const thrown = ITEMS.flatMap(({ name, item, game }) => pathsOf(item)
         .filter((path) => !IDENTITY.has(path))
         .flatMap((path) => [undefined, null, 5].flatMap((value) => {
            const damaged = withValue(item, path, value) as Card | Tracker;
            const before = structuredClone(damaged);
            try {
               run(damaged, game);
            } catch (error) {
               return [`${name} ${path}=${value}: ${(error as Error).message}`];
            }
            expect(damaged, 'the item itself is left alone').toEqual(before);
            return [];
         })));
      expect(thrown).toEqual([]);
   });
});
