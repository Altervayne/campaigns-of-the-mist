// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// -- Component Imports --
import { CardCreationForm } from './CardCreationForm';
import { resolveCardComponent } from './resolveCardComponent';
import { ChallengeCardEditor } from '@/components/organisms/dialogs/ChallengeCardEditor';
import { StatusTrackerCard } from '@/components/organisms/trackers/StatusTracker';
import { StoryTagTrackerCard } from '@/components/organisms/trackers/StoryTagTracker';
import { StoryThemeTrackerCard } from '@/components/organisms/trackers/StoryThemeTracker';

// -- Store Imports --
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';
import { createCharacterStore } from '@/lib/stores/characterStore';

// -- Utils Imports --
import { isUsableCard, isUsableTracker } from '@/lib/character/componentShape';
import { CARD_TYPES, GAMES, filledCard, filledTracker, pathsOf, withValue } from '@/lib/character/componentShapeFixtures';
import { liveElementName } from '@/lib/elementWindow/liveElement';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import type { Card, Tracker } from '@/lib/types/character';
import type { GameSystem } from '@/lib/types/common';

/*
 * The component shape held against the real renderers: whatever single field a card or tracker misses, it is
 * either refused, or imported and drawn without a throw, in play and in edit, expanded, and in its editor.
 */

const t = ((key: string) => key) as unknown as TFunction;
const noop = () => {};

function draw(node: ReactNode, game: GameSystem): void {
   const store = createCharacterStore();
   store.getState().actions.createCharacter(game);
   render(<ActiveCharacterStoreContext.Provider value={store}>{node}</ActiveCharacterStoreContext.Provider>);
   cleanup();
}

/** The card as a sheet of `game` holds it once imported. */
function importedCard(source: Card, game: GameSystem): Card {
   const store = createCharacterStore();
   store.getState().actions.createCharacter(game);
   store.getState().actions.addImportedCard(source);
   return store.getState().character!.cards.find((card) => card.cardType === source.cardType)!;
}

function drawCard(source: Card): void {
   const { game } = source.details;
   const card = importedCard(source, game === 'NEUTRAL' ? 'LEGENDS' : game);
   const Component = resolveCardComponent(card.cardType, game)!;
   for (const isEditing of [false, true]) {
      draw(<Component card={{ ...card, viewMode: 'SIDE_BY_SIDE' }} isEditing={isEditing} />, game);
      if (card.cardType === 'CHALLENGE_CARD') draw(<Component card={card} isEditing={isEditing} isBoardEmbed isExpanded />, game);
   }
   if (card.cardType === 'CHALLENGE_CARD') draw(<ChallengeCardEditor isOpen onOpenChange={noop} card={card} />, game);
   if (card.cardType === 'CHARACTER_THEME') draw(<CardCreationForm game={game} mode="edit" cardData={card} onConfirm={noop} />, game);
   liveElementName(card, t);
}

function drawTracker(tracker: Tracker): void {
   for (const isEditing of [false, true]) {
      if (tracker.trackerType === 'STATUS') draw(<StatusTrackerCard tracker={tracker} isEditing={isEditing} />, 'LEGENDS');
      if (tracker.trackerType === 'STORY_TAG') draw(<StoryTagTrackerCard tracker={tracker} isEditing={isEditing} />, 'LEGENDS');
      if (tracker.trackerType === 'STORY_THEME') draw(<StoryThemeTrackerCard tracker={tracker} isEditing={isEditing} />, 'LEGENDS');
   }
   liveElementName(tracker, t);
}

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(noop); });
afterEach(() => {
   cleanup();
   vi.restoreAllMocks();
});

const CARDS = GAMES.flatMap((game) => CARD_TYPES.filter((type) => type !== 'LOADOUT_THEME' || game === 'OTHERSCAPE').map((type) => [type, game] as const));

/** Each case mounts one card dozens of times, more than the default limit allows on a busy machine. */
const TIMEOUT_MS = 60_000;

describe('a card or tracker the shape takes', { timeout: TIMEOUT_MS }, () => {
   it.each(CARDS)('is drawn: %s of %s', (cardType, game) => {
      const card = filledCard(cardType, game);
      drawCard(card);
      for (const path of pathsOf(card)) {
         const damaged = withValue(card, path);
         if (isUsableCard(damaged)) expect(() => drawCard(damaged), path).not.toThrow();
      }
   });

   it('is drawn: a portrait', () => {
      const portrait = { id: 'p', title: 'Portrait', isFlipped: false, cardType: 'IMAGE_CARD', details: { game: 'NEUTRAL', assetId: null, fit: 'cover', width: 250, height: 250 } };
      for (const path of pathsOf(portrait)) {
         const damaged = withValue(portrait, path);
         if (isUsableCard(damaged)) expect(() => drawCard(damaged), path).not.toThrow();
      }
   });

   it.each(['STATUS', 'STORY_TAG', 'STORY_THEME'] as const)('is drawn: %s', (trackerType) => {
      const tracker = filledTracker(trackerType);
      drawTracker(tracker);
      for (const path of pathsOf(tracker)) {
         const damaged = withValue(tracker, path);
         if (isUsableTracker(damaged)) expect(() => drawTracker(damaged), path).not.toThrow();
      }
   });
});

describe('the pairs of type and game the shape takes', () => {
   it('are the ones with a renderer', () => {
      for (const cardType of CARD_TYPES) {
         for (const game of [...GAMES, 'NEUTRAL'] as const) {
            // A card carrying the fields of every type and game, so only the pair decides.
            const everything = GAMES.flatMap((source) => CARD_TYPES.map((type) => [type, source] as const))
               .filter(([type, source]) => type !== 'LOADOUT_THEME' || source === 'OTHERSCAPE')
               .reduce((fields, [type, source]) => ({ ...filledCard(type, source).details, ...fields }), {});
            const card = { ...filledCard('CHARACTER_CARD', 'LEGENDS'), cardType, details: { ...everything, game } };
            expect(isUsableCard(card), `${cardType} ${game}`).toBe(resolveCardComponent(cardType, game) !== null);
         }
      }
   });
});
