// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'react-dom';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

class ResizeObserverStub {
   observe() {}
   unobserve() {}
   disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

// -- Local Imports --
import { CharacterNameHeader } from '@/components/molecules/CharacterNameHeader';
import { HeroCard } from '@/components/organisms/cards/HeroCard';
import { ChallengeCard } from '@/components/organisms/cards/ChallengeCard';
import { LiveCardWindowBody } from '@/components/organisms/element-window/bodies/LiveCardWindowBody';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';
import { getCharacter, saveCharacter } from '@/lib/character/characterRepository';
import { getOrCreateInstance } from '@/lib/character/characterStoreRegistry';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { liveElementFootprint } from '@/lib/elementWindow/elementWindowSize';
import { emptyChallengeDetails } from '@/lib/utils/character';
import { flushAll } from './flushAll';
import { WORKSPACE_KINDS } from './registry';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { Card, Character, LegendsChallengeDetails, LegendsHeroDetails } from '@/lib/types/character';

/*
 * One stored value shown by several mounted fields. Saving everything commits the field that was edited; the
 * others are one render behind it for a moment and must not write the old value back, whatever the order the
 * fields registered in.
 */

const hero: Card = {
   id: 'hero', title: '', isFlipped: false, cardType: 'CHARACTER_CARD',
   details: { game: 'LEGENDS', characterName: 'Kael', fellowshipRelationships: [], promise: 0, quintessences: [], backpack: [] },
};
const challenge: Card = {
   id: 'challenge', title: 'Marrow-Hag', isFlipped: false, cardType: 'CHALLENGE_CARD',
   details: { ...(emptyChallengeDetails('LEGENDS') as LegendsChallengeDetails), flavor: 'Old flavor.', limits: [{ id: 'l1', name: 'Fear', tier: 3 }] },
};
const character: Character = {
   id: 'char-1', name: 'Kael', game: 'LEGENDS', cards: [hero, challenge], journals: [], sheetLayout: [],
   trackers: { statuses: [], storyTags: [], storyThemes: [] },
};

const instance = () => getOrCreateInstance('char-1');

function Header() {
   const name = instance()((state) => state.character!.name);
   return <CharacterNameHeader name={name} onCommit={instance().getState().actions.updateCharacterName} placeholder="header" />;
}

function useCard(id: string): Card {
   return instance()((state) => state.character!.cards.find((card) => card.id === id)!);
}

function SheetHero() {
   return <HeroCard card={useCard('hero')} isEditing />;
}

function SheetChallenge() {
   return <ChallengeCard card={useCard('challenge')} isEditing />;
}

function CardWindow({ id }: { id: string }) {
   const card = useCard(id);
   return <LiveCardWindowBody instance={instance()} card={card} readOnly={false} editing footprint={liveElementFootprint(card)} actionsSlot={null} />;
}

const mount = (children: ReactNode) => render(<ActiveCharacterStoreContext.Provider value={instance()}>{children}</ActiveCharacterStoreContext.Provider>);
const HERO_NAME = 'HeroCard.characterNamePlaceholder';
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

async function storedNames(): Promise<string[]> {
   const stored = (await getCharacter('char-1'))!;
   return [stored.name, (stored.character.cards[0].details as LegendsHeroDetails).characterName];
}

beforeEach(async () => {
   await drawerDatabase.characters.clear();
   await saveCharacter(character);
   await WORKSPACE_KINDS.character.hydrate('char-1');
});

afterEach(async () => {
   cleanup();
   WORKSPACE_KINDS.character.dispose('char-1');
   await drawerDatabase.characters.clear();
});

describe('a field unmounted right behind a change made elsewhere', () => {
   it('does not write the old value back', () => {
      const { rerender } = mount(<><Header /><SheetHero /></>);
      act(() => {
         flushSync(() => instance().getState().actions.updateCharacterName('Kael the Bold'));
         rerender(<></>);
      });
      expect(instance().getState().character!.name).toBe('Kael the Bold');
   });
});

describe('flushAll with one value in several fields', () => {
   it.each([
      ['before the hero card', () => <><Header /><SheetHero /></>],
      ['after the hero card', () => <><SheetHero /><Header /></>],
      ['before the hero card in a window', () => <><Header /><CardWindow id="hero" /></>],
      ['after the hero card in a window', () => <><CardWindow id="hero" /><Header /></>],
      ['between the card and its window', () => <><SheetHero /><Header /><CardWindow id="hero" /></>],
   ])('keeps a name typed in the sheet header mounted %s', async (_order, fields) => {
      mount(fields());
      type(screen.getByPlaceholderText('header'), 'Kael the Bold');

      expect(await flushAll()).toEqual([]);
      expect(await storedNames()).toEqual(['Kael the Bold', 'Kael the Bold']);
      for (const placeholder of ['header', HERO_NAME]) {
         for (const field of screen.queryAllByPlaceholderText<HTMLInputElement>(placeholder)) expect(field.value).toBe('Kael the Bold');
      }
   });

   it.each([['on the sheet', 0], ['in its window', 1]])('keeps a name typed on the hero card %s', async (_place, index) => {
      mount(<><Header /><SheetHero /><CardWindow id="hero" /></>);
      type(screen.getAllByPlaceholderText(HERO_NAME)[index], 'Kael the Bold');

      expect(await flushAll()).toEqual([]);
      expect(await storedNames()).toEqual(['Kael the Bold', 'Kael the Bold']);
   });

   it('keeps a second edit after the first one was saved', async () => {
      mount(<><Header /><SheetHero /></>);
      type(screen.getByPlaceholderText('header'), 'Kael the Bold');
      expect(await flushAll()).toEqual([]);
      expect(await storedNames()).toEqual(['Kael the Bold', 'Kael the Bold']);
      type(screen.getByPlaceholderText(HERO_NAME), 'Kael the Meek');

      expect(await flushAll()).toEqual([]);
      expect(await storedNames()).toEqual(['Kael the Meek', 'Kael the Meek']);
   });

   it.each([['the sheet holds the limit', 0, 1], ['the window holds the limit', 1, 0]])('keeps two different edits of one card when %s', async (_case, limitAt, flavorAt) => {
      mount(<><SheetChallenge /><CardWindow id="challenge" /></>);
      type(screen.getAllByDisplayValue('Fear')[limitAt], 'Dread');
      type(screen.getAllByPlaceholderText('Common.whatThePlayersSee')[flavorAt], 'Bound to the reeds.');

      expect(await flushAll()).toEqual([]);
      const details = (await getCharacter('char-1'))!.character.cards[1].details as LegendsChallengeDetails;
      expect([details.limits[0].name, details.flavor]).toEqual(['Dread', 'Bound to the reeds.']);
   });
});
