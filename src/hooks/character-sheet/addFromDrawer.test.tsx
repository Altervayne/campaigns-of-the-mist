// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ toast: vi.fn(), store: null as unknown }));

vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string) => key }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('react-hot-toast', () => ({
   default: Object.assign(vi.fn(), {
      success: (key: string) => mocks.toast('success', key),
      error: (key: string) => mocks.toast('error', key),
   }),
}));

// The phone page keeps its real handler; the screens around it are stubs, the drawer one handing it an item.
vi.mock('@/components/mobile/drawer/MobileDrawer', () => ({
   default: ({ onAddToCharacter }: { onAddToCharacter: (item: unknown) => void }) => (
      <button data-testid="add" onClick={(event) => onAddToCharacter(JSON.parse(event.currentTarget.value))} />
   ),
}));
vi.mock('@/components/mobile/menu/MobileBottomTabs', () => ({
   default: ({ onTabChange }: { onTabChange: (tab: string) => void }) => <button data-testid="drawer-tab" onClick={() => onTabChange('drawer')} />,
}));
vi.mock('@/components/mobile/character-sheet/MobileCharacterSheet', () => ({ default: () => null }));
vi.mock('@/components/mobile/menu/MobileFAB', () => ({ default: () => null }));
vi.mock('@/components/mobile/dice/MobileDiceTraySheet', () => ({ MobileDiceTraySheet: () => null }));
vi.mock('@/lib/stores/appSettingsStore', async (importOriginal) => {
   const original = await importOriginal<typeof import('@/lib/stores/appSettingsStore')>();
   original.useAppSettingsStore.setState({ isMobileFABMode: false });
   return original;
});
vi.mock('@/lib/character/characterPersistence', async (importOriginal) => ({ ...(await importOriginal<object>()), useIsBootHydrating: () => false }));
vi.mock('@/lib/character/characterStoreRegistry', async (importOriginal) => ({ ...(await importOriginal<object>()), getActiveCharacterStore: () => mocks.store }));

// -- Component Imports --
import MobileCharacterSheetPage from '@/components/mobile/character-sheet/MobileCharacterSheetPage';

// -- Hook Imports --
import { routeDrawerDrag } from '@/hooks/character-sheet/dnd/dragEndDrawerRoutes';
import { routeSheetDrag } from '@/hooks/character-sheet/dnd/dragEndSheetRoutes';

// -- Store Imports --
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';
import { createCharacterStore } from '@/lib/stores/characterStore';

// -- Utils Imports --
import { filledCard, filledTracker, withValue } from '@/lib/character/componentShapeFixtures';
import { liveElementItemType } from '@/lib/elementWindow/liveElement';

// -- Type Imports --
import type { DragEndDeps, DragEndTarget } from '@/hooks/character-sheet/dnd/dragEndDeps';
import type { DragEndEvent } from '@dnd-kit/core';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { Card, Tracker } from '@/lib/types/character';
import type { DrawerItem, GameSystem } from '@/lib/types/drawer';

/*
 * A card or tracker added to a sheet from inside the app, held to one table on every surface: the drop from
 * the drawer, the drop from another character's sheet, and the phone's drawer menu.
 */

type Add = (store: CharacterStore, content: Card | Tracker, wrapperGame?: GameSystem) => void;

const drawerItem = (content: Card | Tracker, game: GameSystem): DrawerItem => ({
   id: 'item', name: 'Item', type: liveElementItemType(content), game, content,
} as DrawerItem);

const deps = (store: CharacterStore, over: Partial<DragEndDeps>): DragEndDeps => {
   const { character, actions } = store.getState();
   return { character, tNotifications: (key: string) => key, contractIfExpanded: () => {}, ...actions, ...over } as unknown as DragEndDeps;
};
const onSheet = (activeType: string, over: Partial<DragEndTarget> = {}) => ({
   over: { id: 'character-sheet-main-drop-zone' }, overIdStr: 'character-sheet-main-drop-zone', overType: '', activeType, dragSourceCharacterId: null, ...over,
}) as unknown as DragEndTarget;
const wrapperOf = (content: Card | Tracker): GameSystem => ('cardType' in content ? content.details?.game ?? 'NEUTRAL' : 'NEUTRAL');

const SURFACES: Record<string, Add> = {
   'the drop from the drawer': (store, content, game = wrapperOf(content)) => {
      const event = { active: { id: 'item', data: { current: { type: 'drawer-item', item: drawerItem(content, game) } } } } as unknown as DragEndEvent;
      routeDrawerDrag(event, onSheet('drawer-item'), deps(store, {}));
   },
   'the drop from another sheet': (store, content) => {
      const type = 'cardType' in content ? 'sheet-card' : 'sheet-tracker';
      const event = { active: { id: content.id, data: { current: { type } } } } as unknown as DragEndEvent;
      routeSheetDrag(event, onSheet(type, { dragSourceCharacterId: 'another' }), deps(store, { activeDragItem: content }));
   },
   'the phone drawer': (store, content, game = wrapperOf(content)) => {
      mocks.store = store;
      render(<ActiveCharacterStoreContext.Provider value={store}><MobileCharacterSheetPage /></ActiveCharacterStoreContext.Provider>);
      fireEvent.click(screen.getByTestId('drawer-tab'));
      const button = screen.getByTestId('add') as HTMLButtonElement;
      button.value = JSON.stringify(drawerItem(content, game));
      act(() => { fireEvent.click(button); });
   },
};

const portrait = { id: 'p', title: 'Portrait', isFlipped: false, cardType: 'IMAGE_CARD', details: { game: 'NEUTRAL', assetId: null, fit: 'cover', width: 250, height: 250 } } as Card;

function newStore(cards: Card[] = []): CharacterStore {
   const store = createCharacterStore();
   store.getState().actions.createCharacter('LEGENDS');
   store.setState({ character: { ...store.getState().character!, cards, sheetLayout: [] } });
   return store;
}
const held = (store: CharacterStore) => {
   const { cards, trackers } = store.getState().character!;
   return [...cards.map(({ cardType }) => cardType), ...[...trackers.statuses, ...trackers.storyTags, ...trackers.storyThemes].map(({ trackerType }) => trackerType)];
};

const ADDED = ['success', 'Notifications.character.componentImported'];
const DAMAGED = ['error', 'Notifications.general.importFailed'];
const WRONG_GAME = ['error', 'Notifications.general.importFailedWrongGame'];
const WRONG_CHALLENGE = ['error', 'Notifications.general.importFailedWrongGameChallenge'];

beforeEach(() => {
   mocks.toast.mockClear();
   if (!window.matchMedia) vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(cleanup);

describe.each(Object.entries(SURFACES))('%s', (_surface, add) => {
   it.each([
      ['a hero card', filledCard('CHARACTER_CARD', 'LEGENDS')],
      ['a theme', filledCard('CHARACTER_THEME', 'LEGENDS')],
      ['a fellowship', filledCard('GROUP_THEME', 'LEGENDS')],
      ['a challenge', filledCard('CHALLENGE_CARD', 'LEGENDS')],
      ['a portrait', portrait],
      ['a status', filledTracker('STATUS')],
      ['a story tag', filledTracker('STORY_TAG')],
      ['a story theme', filledTracker('STORY_THEME')],
   ])('adds %s and says so', (_what, content) => {
      const store = newStore();
      add(store, content);
      expect(held(store)).toEqual(['cardType' in content ? content.cardType : content.trackerType]);
      expect(mocks.toast.mock.calls).toEqual([ADDED]);
   });

   it.each([
      ['a theme of another game', filledCard('CHARACTER_THEME', 'CITY_OF_MIST'), WRONG_GAME],
      ['a loadout of another game', filledCard('LOADOUT_THEME', 'OTHERSCAPE'), WRONG_GAME],
      ['a challenge of another game', filledCard('CHALLENGE_CARD', 'OTHERSCAPE'), WRONG_CHALLENGE],
      ['a damaged theme', withValue(filledCard('CHARACTER_THEME', 'LEGENDS'), 'details.powerTags') as Card, DAMAGED],
      ['a theme without details', withValue(filledCard('CHARACTER_THEME', 'LEGENDS'), 'details', null) as Card, DAMAGED],
      ['a damaged status', withValue(filledTracker('STATUS'), 'tiers') as Tracker, DAMAGED],
   ])('refuses %s and says why', (_what, content, message) => {
      const store = newStore();
      const before = store.getState().character;
      add(store, content);
      expect(store.getState().character).toBe(before);
      expect(mocks.toast.mock.calls).toEqual([message]);
   });

   it('refuses a second portrait', () => {
      const store = newStore([portrait]);
      add(store, portrait);
      expect(held(store)).toEqual(['IMAGE_CARD']);
      expect(mocks.toast.mock.calls).toEqual([['error', 'Notifications.character.duplicatePortrait']]);
   });
});

describe.each([['the drop from the drawer', SURFACES['the drop from the drawer']], ['the phone drawer', SURFACES['the phone drawer']]] as const)('%s', (_surface, add) => {
   it('holds a card to its own game, whatever its drawer item says', () => {
      const store = newStore();
      add(store, filledCard('CHARACTER_THEME', 'LEGENDS'), 'CITY_OF_MIST');
      expect(mocks.toast.mock.calls).toEqual([ADDED]);

      mocks.toast.mockClear();
      cleanup();
      add(store, filledCard('CHARACTER_THEME', 'CITY_OF_MIST'), 'LEGENDS');
      expect(mocks.toast.mock.calls).toEqual([WRONG_GAME]);
      expect(held(store)).toEqual(['CHARACTER_THEME']);
   });
});

describe('a journal', () => {
   const journal = { id: 'j', title: 'Notes', pages: [{ id: 'pg', text: 'Hi' }], bookmarks: [] };
   const item = { id: 'item', name: 'Notes', type: 'JOURNAL', game: 'NEUTRAL', content: journal };

   it('is added by both drops', () => {
      const store = newStore();
      routeDrawerDrag({ active: { id: 'item', data: { current: { type: 'drawer-item', item } } } } as unknown as DragEndEvent, onSheet('drawer-item'), deps(store, {}));
      routeSheetDrag({ active: { id: 'j', data: { current: { type: 'sheet-journal' } } } } as unknown as DragEndEvent, onSheet('sheet-journal', { dragSourceCharacterId: 'another' }), deps(store, { activeDragItem: journal as never }));
      expect(store.getState().character!.journals).toHaveLength(2);
      expect(mocks.toast.mock.calls).toEqual([ADDED, ADDED]);
   });

   it('is left alone by the phone', () => {
      const store = newStore();
      SURFACES['the phone drawer'](store, journal as never, 'NEUTRAL');
      expect(store.getState().character!.journals).toEqual([]);
      expect(mocks.toast).not.toHaveBeenCalled();
   });
});
