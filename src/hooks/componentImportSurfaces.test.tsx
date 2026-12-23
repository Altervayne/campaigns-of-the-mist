// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

const toasts = vi.hoisted(() => [] as [kind: string, message: unknown][]);
vi.mock('react-hot-toast', () => {
   const record = (kind: string) => (message: unknown) => { toasts.push([kind, message]); };
   return { default: Object.assign(record('plain'), { success: record('success'), error: record('error'), dismiss: () => {} }) };
});
vi.mock('react-i18next', async (original) => ({ ...(await original<object>()), useTranslation: () => ({ t: (key: string) => key }) }));

// -- Hook Imports --
import { useCharacterSheetFileImport } from '@/hooks/character-sheet/useCharacterSheetFileImport';
import { useCharacterFileIO } from '@/hooks/sidebar/useCharacterFileIO';

// -- Store Imports --
import { ActiveCharacterStoreProvider } from '@/lib/character/ActiveCharacterStoreProvider';
import { discardPersistenceHandle } from '@/lib/character/characterPersistence';
import { getActiveCharacterStore, getMenuFallbackInstance } from '@/lib/character/characterStoreRegistry';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { listWorkspaceKinds } from '@/lib/workspaceKind/registry';

// -- Utils Imports --
import { buildCard } from '@/lib/cards/buildCard';
import { APP_VERSION } from '@/lib/config';
import { emptyTracker } from '@/lib/trackers/emptyTracker';
import { createNewCharacter } from '@/lib/utils/character';

// -- Type Imports --
import type { ChangeEvent, DragEvent } from 'react';
import type { Card, Character } from '@/lib/types/character';
import type { GameSystem, GeneralItemType } from '@/lib/types/common';
import type { CreateCardOptions } from '@/lib/types/creation';

/*
 * One table over every way a card or tracker file reaches the character sheet, against the real stores: the
 * sidebar's Import Component, the sheet's own picker, and a file dropped on the sheet.
 */

// ---- The surfaces ----

const wrapper = ActiveCharacterStoreProvider;

/** Each surface as a way to hand it one file, from the sheet that is active at the call. */
const SURFACES: Record<string, () => (file: File) => void> = {
   'the sidebar': () => {
      const { result } = renderHook(() => useCharacterFileIO(), { wrapper });
      return (file) => { void result.current.importComponent(file); };
   },
   'the sheet picker': () => {
      const { result } = renderHook(() => useCharacterSheetFileImport(), { wrapper });
      return (file) => { void result.current.handleFileSelected({ target: { files: [file] } } as unknown as ChangeEvent<HTMLInputElement>); };
   },
   'a drop on the sheet': () => {
      const { result } = renderHook(() => useCharacterSheetFileImport(), { wrapper });
      return (file) => {
         const event = { preventDefault: () => {}, stopPropagation: () => {}, dataTransfer: { types: ['Files'], files: [file] } };
         result.current.getRootProps().onDrop(event as unknown as DragEvent<HTMLElement>);
      };
   },
};

// ---- The files ----

const CARD_OPTIONS = { themebook: 'Book', mainTagName: 'Main', powerTagsCount: 2, weaknessTagsCount: 1 };
const card = (cardType: CreateCardOptions['cardType'], game: GameSystem) => buildCard(game, { cardType, ...CARD_OPTIONS }, 'From file')!;
const portrait = (): Card => ({
   id: 'portrait', title: 'Portrait', isFlipped: false, cardType: 'IMAGE_CARD',
   details: { game: 'NEUTRAL', assetId: null, fit: 'cover', width: 250, height: 250 },
});

function fileOf(fileType: GeneralItemType, content: object, game?: GameSystem): File {
   const stamp = game ?? (content as Partial<Card>).details?.game ?? 'NEUTRAL';
   return new File([JSON.stringify({ fileType, game: stamp, version: APP_VERSION, content })], `${fileType}.cotm`);
}

/** The card with `field` missing from its details. */
function without(source: Card, field: string): Card {
   const details = { ...source.details } as Record<string, unknown>;
   delete details[field];
   return { ...source, details } as unknown as Card;
}

// ---- The sheet ----

const sheet = () => getActiveCharacterStore()?.getState().character ?? null;
const contentOf = (character: Character) => [...character.cards.map((entry) => entry.cardType), ...Object.values(character.trackers).flat().map((entry) => entry.trackerType)];

/** Opens a sheet of `game` holding nothing. */
function openSheet(game: GameSystem, id = 'open-sheet'): void {
   const character: Character = { ...createNewCharacter(id, game), id, cards: [], sheetLayout: [] };
   act(() => useTabManagerStore.getState().actions.openCharacterTab(character, `item-${id}`));
}

async function nextToasts(): Promise<[string, unknown][]> {
   await waitFor(() => expect(toasts.length).toBeGreaterThan(0));
   await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
   return toasts.splice(0);
}

function resetTabs(): void {
   for (const kind of listWorkspaceKinds()) {
      for (const id of kind.instanceIds()) {
         if (kind.type === 'character') discardPersistenceHandle(id);
         kind.dispose(id);
      }
      kind.activate(null);
   }
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
}

beforeEach(() => {
   localStorage.clear();
   resetTabs();
   getMenuFallbackInstance();
   toasts.length = 0;
   vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
   cleanup();
   resetTabs();
   vi.restoreAllMocks();
});

const IMPORTED = ['success', 'Notifications.character.componentImported'];
const FAILED = ['error', 'Notifications.general.importFailed'];
const WRONG_GAME = ['error', 'Notifications.general.importFailedWrongGame'];
const WRONG_GAME_CHALLENGE = ['error', 'Notifications.general.importFailedWrongGameChallenge'];
const NO_CHARACTER = ['error', 'Notifications.general.importFailedNoCharacter'];
const DUPLICATE = ['error', 'Notifications.character.duplicatePortrait'];

const GAMES = ['LEGENDS', 'CITY_OF_MIST', 'OTHERSCAPE'] as const;
const CARD_TYPES = ['CHARACTER_CARD', 'CHARACTER_THEME', 'GROUP_THEME', 'CHALLENGE_CARD'] as const;

type Case = [name: string, game: GameSystem, file: () => File, outcome: string[], added: string[]];

const ACCEPTED: Case[] = [
   ...GAMES.flatMap((game) => CARD_TYPES.map((type): Case => [`a ${game} ${type}`, game, () => fileOf(type, card(type, game)), IMPORTED, [type]])),
   ['a loadout', 'OTHERSCAPE', () => fileOf('LOADOUT_THEME', card('LOADOUT_THEME', 'OTHERSCAPE')), IMPORTED, ['LOADOUT_THEME']],
   ['a portrait', 'LEGENDS', () => fileOf('IMAGE_CARD', portrait()), IMPORTED, ['IMAGE_CARD']],
   ['a portrait stamped with another game', 'LEGENDS', () => fileOf('IMAGE_CARD', { ...portrait(), details: { game: 'OTHERSCAPE', assetId: null, fit: 'cover' } }), IMPORTED, ['IMAGE_CARD']],
   ['a card whose envelope is neutral', 'LEGENDS', () => fileOf('GROUP_THEME', card('GROUP_THEME', 'LEGENDS'), 'NEUTRAL'), IMPORTED, ['GROUP_THEME']],
   ['a card whose envelope names another game', 'LEGENDS', () => fileOf('GROUP_THEME', card('GROUP_THEME', 'LEGENDS'), 'OTHERSCAPE'), IMPORTED, ['GROUP_THEME']],
   ['a status', 'LEGENDS', () => fileOf('STATUS_TRACKER', emptyTracker('STATUS')), IMPORTED, ['STATUS']],
   ['a story tag', 'LEGENDS', () => fileOf('STORY_TAG_TRACKER', emptyTracker('STORY_TAG')), IMPORTED, ['STORY_TAG']],
   ['a story theme', 'LEGENDS', () => fileOf('STORY_THEME_TRACKER', emptyTracker('STORY_THEME')), IMPORTED, ['STORY_THEME']],
   ['a tracker stamped with another game', 'CITY_OF_MIST', () => fileOf('STORY_THEME_TRACKER', { ...emptyTracker('STORY_THEME'), game: 'LEGENDS' }, 'LEGENDS'), IMPORTED, ['STORY_THEME']],
];

const REFUSED: Case[] = [
   ...CARD_TYPES.map((type): Case => [`a ${type} of another game`, 'LEGENDS', () => fileOf(type, card(type, 'OTHERSCAPE')), type === 'CHALLENGE_CARD' ? WRONG_GAME_CHALLENGE : WRONG_GAME, []]),
   ['a card of another game in a neutral envelope', 'LEGENDS', () => fileOf('GROUP_THEME', card('GROUP_THEME', 'OTHERSCAPE'), 'NEUTRAL'), WRONG_GAME, []],
   ['a card of another game in an envelope of the sheet game', 'LEGENDS', () => fileOf('GROUP_THEME', card('GROUP_THEME', 'OTHERSCAPE'), 'LEGENDS'), WRONG_GAME, []],
   ['a loadout nothing can draw', 'LEGENDS', () => fileOf('LOADOUT_THEME', { ...card('GROUP_THEME', 'LEGENDS'), cardType: 'LOADOUT_THEME' }), FAILED, []],
   ['a neutral theme nothing can draw', 'LEGENDS', () => fileOf('GROUP_THEME', { ...card('GROUP_THEME', 'LEGENDS'), details: { ...card('GROUP_THEME', 'LEGENDS').details, game: 'NEUTRAL' } }), FAILED, []],
   ['a damaged character card', 'LEGENDS', () => fileOf('CHARACTER_CARD', without(card('CHARACTER_CARD', 'LEGENDS'), 'fellowshipRelationships')), FAILED, []],
   ['a damaged theme', 'LEGENDS', () => fileOf('CHARACTER_THEME', without(card('CHARACTER_THEME', 'LEGENDS'), 'powerTags')), FAILED, []],
   ['a card with null details', 'LEGENDS', () => fileOf('CHARACTER_CARD', { ...card('CHARACTER_CARD', 'LEGENDS'), details: null }, 'LEGENDS'), FAILED, []],
   ['a damaged status', 'LEGENDS', () => fileOf('STATUS_TRACKER', { ...emptyTracker('STATUS'), tiers: undefined }), FAILED, []],
   ['a tracker of no known kind', 'LEGENDS', () => fileOf('STATUS_TRACKER', { ...emptyTracker('STATUS'), trackerType: undefined }), FAILED, []],
   ['a post-it', 'LEGENDS', () => fileOf('POST_IT', { id: 'p', text: 'note' }), FAILED, []],
];

describe.each(Object.entries(SURFACES))('importing a component through %s', (_, mountSurface) => {
   it.each([...ACCEPTED, ...REFUSED])('%s on a %s sheet', async (_name, game, file, outcome, added) => {
      openSheet(game);
      mountSurface()(file());

      expect(await nextToasts()).toEqual([outcome]);
      expect(contentOf(sheet()!)).toEqual(added);
      expect(sheet()!.sheetLayout.map((entry) => entry.id)).toEqual(sheet()!.cards.map((entry) => entry.id));
   });

   it('refuses a second portrait and keeps the first', async () => {
      openSheet('LEGENDS');
      const importOn = mountSurface();
      importOn(fileOf('IMAGE_CARD', portrait()));
      await nextToasts();
      const [first] = sheet()!.cards;

      importOn(fileOf('IMAGE_CARD', portrait()));
      expect(await nextToasts()).toEqual([DUPLICATE]);
      expect(sheet()!.cards).toEqual([first]);
   });

   it('replaces the character card in place', async () => {
      openSheet('LEGENDS');
      const importOn = mountSurface();
      importOn(fileOf('CHARACTER_CARD', card('CHARACTER_CARD', 'LEGENDS')));
      await nextToasts();
      importOn(fileOf('CHARACTER_CARD', { ...card('CHARACTER_CARD', 'LEGENDS'), title: 'Second' }));
      expect(await nextToasts()).toEqual([IMPORTED]);
      expect(sheet()!.cards.map((entry) => entry.title)).toEqual(['Second']);
      expect(sheet()!.sheetLayout).toHaveLength(1);
   });

   it.each(['GROUP_THEME', 'STATUS_TRACKER'] as const)('refuses a %s with no character loaded', async (type) => {
      const content = type === 'GROUP_THEME' ? card(type, 'LEGENDS') : emptyTracker('STATUS');
      mountSurface()(fileOf(type, content));
      expect(await nextToasts()).toEqual([NO_CHARACTER]);
      expect(sheet()).toBeNull();
   });

   it('refuses a type that is no component the same way with no character loaded', async () => {
      mountSurface()(fileOf('POST_IT', { id: 'p', text: 'note' }));
      expect(await nextToasts()).toEqual([FAILED]);
   });

   it('adds to the sheet that was active when the file was handed over', async () => {
      openSheet('LEGENDS', 'other-sheet');
      openSheet('LEGENDS');
      mountSurface()(fileOf('GROUP_THEME', card('GROUP_THEME', 'LEGENDS')));
      act(() => useTabManagerStore.getState().actions.setActiveTab('other-sheet'));

      expect(await nextToasts()).toEqual([IMPORTED]);
      expect(contentOf(sheet()!)).toEqual([]);
      act(() => useTabManagerStore.getState().actions.setActiveTab('open-sheet'));
      expect(contentOf(sheet()!)).toEqual(['GROUP_THEME']);
   });
});
