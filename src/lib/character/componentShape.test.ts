// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { isUsableCard, isUsableTracker } from './componentShape';
import { CARD_TYPES, GAMES, filledCard, filledTracker, pathsOf, withValue } from './componentShapeFixtures';
import { buildCard } from '@/lib/cards/buildCard';
import { createCharacterStore } from '@/lib/stores/characterStore';
import { emptyTracker } from '@/lib/trackers/emptyTracker';

// -- Type Imports --
import type { Character } from '@/lib/types/character';
import type { GameSystem } from '@/lib/types/common';
import type { CardType } from './componentShapeFixtures';

/** A round trip through a file, which drops every undefined field. */
const fromFile = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** The fields whose absence alone gets `source` refused. */
const requiredPaths = (source: unknown, isUsable: (value: unknown) => boolean) =>
   pathsOf(source).filter((path) => !isUsable(withValue(source, path))).sort();

const THEME = ['mainTag', 'powerTags', 'powerTags.0.id', 'weaknessTags', 'weaknessTags.0.id', 'improvements', 'improvements.0.id'];
const CHALLENGE = [
   'flavor', 'limits', 'limits.0.id', 'statuses', 'statuses.0.id', 'tags', 'tags.0.id', 'specials', 'specials.0.id', 'specials.0.body',
   'abilities', 'abilities.0.id', 'abilities.0.flavor', 'abilities.0.consequences', 'abilities.0.consequences.0.id', 'abilities.0.consequences.0.text',
];

/** The detail fields a file must carry, per type and game. Everything else may be missing. */
const REQUIRED: [CardType, GameSystem, string[]][] = [
   ['CHARACTER_CARD', 'LEGENDS', ['characterName', 'fellowshipRelationships', 'fellowshipRelationships.0.id', 'quintessences', 'quintessences.0.id', 'backpack', 'backpack.0.id']],
   ['CHARACTER_CARD', 'CITY_OF_MIST', ['characterName', 'crewMembers', 'crewMembers.0.id', 'nemeses', 'nemeses.0.id']],
   ['CHARACTER_CARD', 'OTHERSCAPE', ['crewRelationships', 'crewRelationships.0.id', 'specials', 'specials.0.id']],
   ...GAMES.map((game): [CardType, GameSystem, string[]] => ['CHARACTER_THEME', game, [...THEME, 'themebook', 'themeType']]),
   ...GAMES.map((game): [CardType, GameSystem, string[]] => ['GROUP_THEME', game, THEME]),
   ['LOADOUT_THEME', 'OTHERSCAPE', THEME],
   ['CHALLENGE_CARD', 'LEGENDS', [...CHALLENGE, 'types', 'mightyTags', 'mightyTags.0.id', 'mightyTags.0.level']],
   ['CHALLENGE_CARD', 'OTHERSCAPE', CHALLENGE],
   ['CHALLENGE_CARD', 'CITY_OF_MIST', [
      'flavor', 'spectrums', 'spectrums.0.id', 'customMoves', 'customMoves.0.id', 'customMoves.0.description',
      'hardMoves', 'hardMoves.0.id', 'hardMoves.0.text', 'softMoves', 'softMoves.0.id', 'softMoves.0.text',
   ]],
];

describe('isUsableCard', () => {
   it.each(REQUIRED)('takes a %s of %s, and only misses what the app reads bare', (cardType, game, fields) => {
      const card = filledCard(cardType, game);
      expect(isUsableCard(fromFile(card))).toBe(true);

      const required = ['id', 'cardType', 'details', 'details.game', ...fields.map((field) => `details.${field}`)];
      if (cardType === 'CHALLENGE_CARD') required.push('title');
      expect(requiredPaths(card, isUsableCard)).toEqual(required.sort());
   });

   it('takes every fresh card, and a card of no other type and game', () => {
      for (const game of GAMES) {
         for (const cardType of CARD_TYPES) {
            const card = buildCard(game, { cardType, powerTagsCount: 0, weaknessTagsCount: 0 });
            if (card) expect(isUsableCard(fromFile(card)), `${game} ${cardType}`).toBe(true);
         }
      }
      const theme = filledCard('GROUP_THEME', 'LEGENDS');
      for (const cardType of ['LOADOUT_THEME', 'POST_IT', 'FULL_BOARD', undefined]) expect(isUsableCard({ ...theme, cardType })).toBe(false);
      expect(isUsableCard(withValue(theme, 'details.game', 'NEUTRAL'))).toBe(false);
   });

   it('takes every card a sheet makes', () => {
      for (const game of GAMES) {
         const store = createCharacterStore();
         const { createCharacter, addPortrait, addChallengeCard } = store.getState().actions;
         createCharacter(game);
         addPortrait();
         addChallengeCard();
         const { cards } = store.getState().character as Character;
         expect(cards.map((card) => card.cardType)).toEqual(['CHARACTER_CARD', 'IMAGE_CARD', 'CHALLENGE_CARD']);
         for (const card of cards) expect(isUsableCard(fromFile(card)), `${game} ${card.cardType}`).toBe(true);
      }
   });

   it('needs only an id and a title of a portrait', () => {
      const portrait = { id: 'p', title: 'Portrait', isFlipped: false, cardType: 'IMAGE_CARD', details: { game: 'NEUTRAL', assetId: null, fit: 'cover', width: 250, height: 250 } };
      expect(isUsableCard(portrait)).toBe(true);
      expect(requiredPaths(portrait, isUsableCard)).toEqual(['cardType', 'details', 'details.game', 'id', 'title']);
   });

   it.each([
      ['an object where text is drawn', 'details.quest', {}],
      ['an object as a tag name', 'details.powerTags.0.name', {}],
      ['a list that is an object', 'details.powerTags', {}],
      ['a null row', 'details.powerTags.0', null],
      ['a null main tag', 'details.mainTag', null],
      ['null details', 'details', null],
   ])('refuses %s', (_, path, value) => {
      expect(isUsableCard(withValue(filledCard('GROUP_THEME', 'LEGENDS'), path, value))).toBe(false);
   });

   it('refuses a mighty tag of a level with no icon', () => {
      expect(isUsableCard(withValue(filledCard('CHALLENGE_CARD', 'LEGENDS'), 'details.mightyTags.0.level', 'Cosmic'))).toBe(false);
   });
});

describe('isUsableTracker', () => {
   it.each([
      ['STATUS', ['id', 'name', 'tiers', 'trackerType']],
      ['STORY_TAG', ['id', 'name', 'trackerType']],
      ['STORY_THEME', ['id', 'mainTag', 'mainTag.name', 'name', 'powerTags', 'powerTags.0.id', 'trackerType', 'weaknessTags', 'weaknessTags.0.id']],
   ] as const)('takes a %s, and only misses what the app reads bare', (trackerType, required) => {
      const tracker = filledTracker(trackerType);
      expect(isUsableTracker(fromFile(tracker))).toBe(true);
      expect(isUsableTracker(fromFile(emptyTracker(trackerType)))).toBe(true);
      expect(requiredPaths(tracker, isUsableTracker)).toEqual(required);
   });

   it('refuses anything else', () => {
      for (const value of [null, undefined, 'STATUS', [], {}, { ...emptyTracker('STATUS'), trackerType: 'toString' }, filledCard('GROUP_THEME', 'LEGENDS')]) {
         expect(isUsableTracker(value)).toBe(false);
      }
   });
});
