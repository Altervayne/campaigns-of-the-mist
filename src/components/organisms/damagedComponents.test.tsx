// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Other Library Imports --
import { DndContext } from '@dnd-kit/core';

const mocks = vi.hoisted(() => ({ liveContent: null as unknown }));

vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('@/hooks/drawer/useReferencedDrawerItem', () => ({
   useReferencedDrawerItem: (id: string | null) => ({ content: id ? mocks.liveContent : null, status: id ? 'live' : 'idle' }),
}));

// -- React Imports --
import { createRef } from 'react';

// -- Component Imports --
import { MobileCardReorderView } from '@/components/mobile/character-sheet/MobileCardReorderView';
import { MobileSheetCardSlot } from '@/components/mobile/character-sheet/MobileSheetCardSlot';
import { MobileTrackersSection } from '@/components/mobile/character-sheet/MobileTrackersSection';
import { DragOverlayContent } from '@/components/molecules/DragOverlayContent';
import { BoardCardItem } from '@/components/organisms/board/items/BoardCardItem';
import { BoardTrackerItem } from '@/components/organisms/board/items/BoardTrackerItem';
import { CardRenderer } from '@/components/organisms/cards/CardRenderer';
import { CardsSection } from '@/components/organisms/CardsSection';
import { ChallengeCardEditor } from '@/components/organisms/dialogs/ChallengeCardEditor';
import { CreateCardDialog } from '@/components/organisms/dialogs/CreateCardDialog';
import { DrawerItemPreview } from '@/components/organisms/drawer/DrawerItemPreview';
import { DrawerEmbedElement } from '@/components/organisms/element-window/bodies/DrawerEmbedElement';
import { StatusTrackerCard } from '@/components/organisms/trackers/StatusTracker';
import { StoryThemeTrackerCard } from '@/components/organisms/trackers/StoryThemeTracker';
import { TrackersSection } from '@/components/organisms/TrackersSection';
import { TooltipProvider } from '@/components/ui/tooltip';

// -- Store and Hook Imports --
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';
import { createCharacterStore, useCharacterStore } from '@/lib/stores/characterStore';

// -- Utils Imports --
import { filledCard, filledTracker, withValue } from '@/lib/character/componentShapeFixtures';
import { resolveSheetItems } from '@/lib/character/sheetLayout';
import { liveElementItemType } from '@/lib/elementWindow/liveElement';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { BoardItem, BoardItemContent, CardBoardContent, TrackerBoardContent } from '@/lib/types/board';
import type { Card, Character, StatusTracker, StoryTagTracker, StoryThemeTracker, Tracker } from '@/lib/types/character';
import type { DrawerItem } from '@/lib/types/drawer';

/*
 * A damaged card or tracker on every surface that draws one: it shows the placeholder, its healthy neighbour
 * still draws, and the stored item is left as it was.
 */

const CANNOT_DISPLAY = 'Common.cannotDisplay';
const noop = () => {};

const healthyCard = { ...filledCard('CHALLENGE_CARD', 'LEGENDS'), id: 'healthy', title: 'Healthy' } as Card;
const healthyTracker = { ...filledTracker('STATUS'), id: 'healthy', name: 'Healthy' } as Tracker;

const DAMAGED_CARDS: Record<string, Card> = {
   'hero without its relationships': withValue({ ...filledCard('CHARACTER_CARD', 'LEGENDS'), id: 'bad' }, 'details.fellowshipRelationships') as Card,
   'theme without its power tags': withValue({ ...filledCard('CHARACTER_THEME', 'LEGENDS'), id: 'bad' }, 'details.powerTags') as Card,
   'theme without details': withValue({ ...filledCard('CHARACTER_THEME', 'LEGENDS'), id: 'bad' }, 'details', null) as Card,
   'challenge with a broken status': withValue({ ...filledCard('CHALLENGE_CARD', 'LEGENDS'), id: 'bad' }, 'details.statuses', [null]) as Card,
};
const DAMAGED_TRACKERS: Record<string, Tracker> = {
   'status without tiers': withValue({ ...filledTracker('STATUS'), id: 'bad' }, 'tiers') as Tracker,
   'story theme without a main tag': withValue({ ...filledTracker('STORY_THEME'), id: 'bad' }, 'mainTag') as Tracker,
};

function newStore(cards: Card[], trackers: Tracker[]): CharacterStore {
   const store = createCharacterStore();
   store.getState().actions.createCharacter('LEGENDS');
   const character: Character = {
      ...store.getState().character!,
      cards,
      sheetLayout: cards.map((card) => ({ kind: 'card', id: card.id })),
      trackers: {
         statuses: trackers.filter((tracker) => tracker.trackerType === 'STATUS') as StatusTracker[],
         storyTags: trackers.filter((tracker) => tracker.trackerType === 'STORY_TAG') as StoryTagTracker[],
         storyThemes: trackers.filter((tracker) => tracker.trackerType === 'STORY_THEME') as StoryThemeTracker[],
      },
   };
   store.setState({ character });
   return store;
}

function mount(node: ReactNode, store = newStore([], [])) {
   return render(
      <TooltipProvider>
         <ActiveCharacterStoreContext.Provider value={store}>
            <DndContext>{node}</DndContext>
         </ActiveCharacterStoreContext.Provider>
      </TooltipProvider>,
   );
}

function Sheet({ isEditing }: { isEditing: boolean }) {
   const character = useCharacterStore((state) => state.character)!;
   const adders = { onAddCard: noop, onAddPortrait: noop, onAddChallenge: noop, onAddJournal: noop, onAddStatus: noop, onAddStoryTag: noop };
   return (
      <>
         <TrackersSection
            character={character}
            isEditing={isEditing}
            areTrackersEditable={isEditing}
            onExport={noop}
            {...adders}
            statusIds={character.trackers.statuses.map(({ id }) => id)}
            storyTagIds={character.trackers.storyTags.map(({ id }) => id)}
            storyThemeIds={character.trackers.storyThemes.map(({ id }) => id)}
         />
         <CardsSection character={character} isEditing={isEditing} onExport={noop} onEditCard={noop} {...adders} />
      </>
   );
}

const drawerItem = (content: Card | Tracker): DrawerItem => ({
   id: `item-${content.id}`, name: `item-${content.id}`, game: 'cardType' in content ? 'LEGENDS' : 'NEUTRAL', type: liveElementItemType(content), content,
} as DrawerItem);

function boardItem(content: BoardItemContent): BoardItem {
   return { id: 'board-item', boardId: 'b', kind: content.kind, x: 0, y: 0, width: 250, height: 600, z: 1, content } as unknown as BoardItem;
}

function Embed({ data, mode, isSelected = false }: { data: Card | Tracker; mode: 'copy' | 'reference'; isSelected?: boolean }) {
   const base = mode === 'copy' ? { mode, data } : { mode, sourceDrawerItemId: 'source', lastKnown: data };
   const shared = { isSelected, toolbarSlot: null, onContentChange: noop, onCacheLastKnown: noop, onAdoptSource: noop, onDelete: noop };
   if ('cardType' in data) {
      const content = { kind: 'card', ...base } as CardBoardContent;
      return <BoardCardItem item={boardItem(content)} content={content} {...shared} />;
   }
   const content = { kind: 'tracker', ...base } as TrackerBoardContent;
   return <BoardTrackerItem item={boardItem(content)} content={content} {...shared} />;
}

/** One surface: the damaged item, then its healthy neighbour, each in a tree of its own when the surface holds one. */
type Surface = (bad: Card | Tracker, good: Card | Tracker) => void;
const each = (draw: (item: Card | Tracker) => ReactNode): Surface => (bad, good) => {
   mount(<>{draw(bad)}{draw(good)}</>);
};
const isCard = (item: Card | Tracker): item is Card => 'cardType' in item;
const storeOf = (...items: (Card | Tracker)[]) => newStore(items.filter(isCard), items.filter((item): item is Tracker => !isCard(item)));

const SHARED_SURFACES: Record<string, Surface> = {
   'the sheet in play': (bad, good) => { mount(<Sheet isEditing={false} />, storeOf(bad, good)); },
   'the sheet in edit': (bad, good) => { mount(<Sheet isEditing />, storeOf(bad, good)); },
   'the drag overlay': each((item) => <DragOverlayContent activeDragItem={item} isEditing={false} isCompactDrawer={false} />),
   'the drag overlay of a drawer item': each((item) => <DragOverlayContent activeDragItem={drawerItem(item)} isEditing={false} isCompactDrawer={false} />),
   'a drawer preview': each((item) => <DrawerItemPreview item={drawerItem(item)} />),
   'an unselected board copy': each((item) => <Embed data={item} mode="copy" />),
   'a selected board copy': each((item) => <Embed data={item} mode="copy" isSelected />),
   'an element window': each((item) => <DrawerEmbedElement data={item} isEditing={false} footprint={{ width: 250, height: 600 }} />),
};
const CARD_SURFACES: Record<string, Surface> = {
   ...SHARED_SURFACES,
   'the phone slot': each((item) => <MobileSheetCardSlot item={{ kind: 'card', id: item.id, card: item as Card }} isLeftHanded={false} isEditing={false} />),
   'the phone overview': (bad, good) => {
      const store = storeOf(bad, good);
      mount(<MobileCardReorderView items={resolveSheetItems(store.getState().character!)} isMobileFABMode={false} isLeftHanded={false} onSelectItem={noop} />, store);
   },
};
const TRACKER_SURFACES: Record<string, Surface> = {
   ...SHARED_SURFACES,
   'the phone trackers': (bad, good) => {
      const store = storeOf(bad, good);
      mount(
         <MobileTrackersSection
            character={store.getState().character!} areTrackersEditable={false} isEditing={false} isMobileFABMode={false} isLeftHanded={false}
            selectedTrackerId={null} onSelectTracker={noop} onAddStatus={noop} onAddStoryTag={noop} onAddStoryTheme={noop}
         />,
         store,
      );
   },
};

/** The neighbour shows its name, as text or in its edit field. */
const isHealthyDrawn = () => screen.queryAllByText('Healthy').length + screen.queryAllByDisplayValue('Healthy').length > 0;

const pairs = (surfaces: Record<string, Surface>, damaged: Record<string, Card | Tracker>) =>
   Object.entries(surfaces).flatMap(([surface, draw]) => Object.entries(damaged).map(([what, item]) => ({ surface, draw, what, item })));

beforeEach(() => {
   vi.spyOn(console, 'error').mockImplementation(noop);
   if (!('ResizeObserver' in globalThis)) vi.stubGlobal('ResizeObserver', class { observe = noop; unobserve = noop; disconnect = noop; });
   if (!window.matchMedia) vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: noop, removeEventListener: noop }));
});
afterEach(() => {
   cleanup();
   vi.restoreAllMocks();
});

describe('a whole card or tracker', () => {
   const theme = { ...filledCard('CHARACTER_THEME', 'LEGENDS'), id: 'whole' } as Card;
   const tag = { ...filledTracker('STORY_THEME'), id: 'whole' } as Tracker;

   it.each([...pairs(CARD_SURFACES, { theme }), ...pairs(TRACKER_SURFACES, { tag })])('$what is drawn on $surface', ({ draw, item }) => {
      draw(item, 'cardType' in item ? healthyCard : healthyTracker);
      expect(isHealthyDrawn()).toBe(true);
      expect(screen.queryByText(CANNOT_DISPLAY)).toBeNull();
   });
});

describe('a damaged card', () => {
   it.each(pairs(CARD_SURFACES, DAMAGED_CARDS))('$what shows the placeholder on $surface', ({ draw, item }) => {
      const before = structuredClone(item);
      draw(item, healthyCard);
      expect(isHealthyDrawn()).toBe(true);
      expect(screen.getAllByText(CANNOT_DISPLAY)).toHaveLength(1);
      expect(item).toEqual(before);
   });

   it.each(Object.entries(DAMAGED_CARDS))('%s shows the placeholder in a board reference', (_what, item) => {
      mocks.liveContent = item;
      mount(<Embed data={item} mode="reference" />);
      expect(screen.getByText(CANNOT_DISPLAY)).toBeTruthy();
   });
});

describe('a damaged tracker', () => {
   it.each(pairs(TRACKER_SURFACES, DAMAGED_TRACKERS))('$what shows the placeholder on $surface', ({ draw, item }) => {
      const before = structuredClone(item);
      draw(item, healthyTracker);
      expect(isHealthyDrawn()).toBe(true);
      expect(screen.getAllByText(CANNOT_DISPLAY)).toHaveLength(1);
      expect(item).toEqual(before);
   });

   it.each(Object.entries(DAMAGED_TRACKERS))('%s shows the placeholder in a board reference', (_what, item) => {
      mocks.liveContent = item;
      mount(<Embed data={item} mode="reference" />);
      expect(screen.getByText(CANNOT_DISPLAY)).toBeTruthy();
   });
});

/** Hovers the element holding the placeholder, which reveals its handle. */
async function reveal(): Promise<HTMLElement> {
   const root = screen.getByText(CANNOT_DISPLAY).closest<HTMLElement>('.relative')!.parentElement!;
   // Framer listens for the native event, which testing-library's own helper replaces.
   root.dispatchEvent(new MouseEvent('pointerenter'));
   await waitFor(() => expect(root.querySelector('[data-toolbar-handle]')).not.toBeNull());
   return root;
}

describe('the placeholder on the sheet', () => {
   const deleteButton = (root: HTMLElement) => root.querySelector<HTMLElement>('button:has(.lucide-trash-2), button:has(.lucide-trash2)');

   it.each([
      ['theme', DAMAGED_CARDS['theme without its power tags']],
      ['challenge', DAMAGED_CARDS['challenge with a broken status']],
      ['theme without details', DAMAGED_CARDS['theme without details']],
      ['status', DAMAGED_TRACKERS['status without tiers']],
      ['story theme', DAMAGED_TRACKERS['story theme without a main tag']],
   ])('deletes a damaged %s in edit mode, and only there', async (_what, item) => {
      const store = storeOf(item);
      const { unmount } = mount(<Sheet isEditing={false} />, store);
      expect(deleteButton(await reveal())).toBeNull();
      unmount();

      mount(<Sheet isEditing />, store);
      fireEvent.click(deleteButton(await reveal())!);
      const { cards, trackers } = store.getState().character!;
      expect([...cards, ...trackers.statuses, ...trackers.storyThemes]).toEqual([]);
   });

   it('offers no delete for a character card, like the card itself', async () => {
      mount(<Sheet isEditing />, storeOf(DAMAGED_CARDS['hero without its relationships']));
      expect(deleteButton(await reveal())).toBeNull();
   });

   it('draws the card again once the stored card is whole', () => {
      const store = storeOf(DAMAGED_CARDS['theme without its power tags']);
      mount(<Sheet isEditing={false} />, store);
      expect(screen.getByText(CANNOT_DISPLAY)).toBeTruthy();

      const whole = { ...filledCard('CHARACTER_THEME', 'LEGENDS'), id: 'bad' } as Card;
      act(() => store.setState({ character: { ...store.getState().character!, cards: [whole] } }));
      expect(screen.queryByText(CANNOT_DISPLAY)).toBeNull();
   });

   it('draws the tracker again once an undo brings it back whole', () => {
      const store = storeOf(healthyTracker);
      mount(<Sheet isEditing={false} />, store);
      const { character } = store.getState();
      act(() => store.setState({ character: { ...character!, trackers: { ...character!.trackers, statuses: [withValue(healthyTracker, 'tiers') as StatusTracker] } } }));
      expect(screen.getByText(CANNOT_DISPLAY)).toBeTruthy();

      act(() => store.temporal.getState().undo());
      expect(screen.queryByText(CANNOT_DISPLAY)).toBeNull();
      expect(screen.getByText('Healthy')).toBeTruthy();
   });

   it('names the item when it has a plain name', () => {
      mount(<Sheet isEditing={false} />, storeOf({ ...DAMAGED_TRACKERS['status without tiers'], name: 'Burning' } as Tracker));
      expect(screen.getByText('Burning')).toBeTruthy();
   });
});

describe('an item with no content at all', () => {
   it('shows the unavailable panel on the board and in the drawer', () => {
      const shared = { isSelected: false, toolbarSlot: null, onContentChange: noop, onCacheLastKnown: noop, onAdoptSource: noop, onDelete: noop };
      const card = { kind: 'card', mode: 'copy', data: null } as unknown as CardBoardContent;
      const tracker = { kind: 'tracker', mode: 'copy', data: null } as unknown as TrackerBoardContent;
      mount(
         <>
            <BoardCardItem item={boardItem(card)} content={card} {...shared} />
            <BoardTrackerItem item={boardItem(tracker)} content={tracker} {...shared} />
            <DrawerItemPreview item={{ ...drawerItem(healthyCard), content: null } as unknown as DrawerItem} />
         </>,
      );
      expect(screen.getAllByText('BoardView.embeddedUnavailable')).toHaveLength(2);
      expect(screen.getByText('Drawer.Types.unavailablePreview')).toBeTruthy();
   });
});

describe('a card on the sheet', () => {
   it('hands its root element to the ref, whole or damaged', () => {
      for (const card of [healthyCard, DAMAGED_CARDS['theme without its power tags']]) {
         const ref = createRef<HTMLDivElement>();
         const { container } = mount(<CardRenderer ref={ref} card={card} isEditing={false} />);
         expect(ref.current).not.toBeNull();
         expect(ref.current).toBe(container.firstElementChild);
         cleanup();
      }
   });
});

describe('the placeholder box', () => {
   const theme = DAMAGED_CARDS['theme without its power tags'];
   const challenge = DAMAGED_CARDS['challenge with a broken status'];
   it.each([
      ['a flip card', <CardRenderer card={theme} />, '250px', '600px'],
      ['both faces side by side', <CardRenderer card={{ ...theme, viewMode: 'SIDE_BY_SIDE' }} />, '504px', '600px'],
      ['both faces stacked on the phone', <CardRenderer card={{ ...theme, viewMode: 'SIDE_BY_SIDE' }} useVerticalStack />, '250px', '1208px'],
      ['a dragged side-by-side card', <CardRenderer card={{ ...theme, viewMode: 'SIDE_BY_SIDE' }} isSnapshot />, '250px', '600px'],
      ['a preview row', <CardRenderer card={{ ...theme, viewMode: 'SIDE_BY_SIDE' }} isDrawerPreview />, '250px', '120px'],
      ['an expanded challenge', <CardRenderer card={challenge} isBoardEmbed isExpanded />, '100%', '100%'],
      ['a status', <StatusTrackerCard tracker={DAMAGED_TRACKERS['status without tiers'] as StatusTracker} />, '220px', '100px'],
      ['a story theme', <StoryThemeTrackerCard tracker={DAMAGED_TRACKERS['story theme without a main tag'] as StoryThemeTracker} />, '250px', '220px'],
   ])('is the size of %s', (_what, node, width, height) => {
      mount(node);
      const { style } = screen.getByText(CANNOT_DISPLAY).closest<HTMLElement>('.relative')!;
      expect([style.width, style.height]).toEqual([width, height]);
   });
});

describe('the details dialog of a damaged card', () => {
   it('says so instead of taking the page down: theme without a themebook', () => {
      const card = withValue(filledCard('CHARACTER_THEME', 'LEGENDS'), 'details.themebook') as Card;
      mount(<CreateCardDialog isOpen onOpenChange={noop} onConfirm={noop} mode="edit" cardData={card} game="LEGENDS" />);
      expect(screen.getByText(CANNOT_DISPLAY)).toBeTruthy();
   });

   it.each([
      ['without its abilities', withValue(filledCard('CHALLENGE_CARD', 'LEGENDS'), 'details.abilities') as Card],
      ['without details', withValue(filledCard('CHALLENGE_CARD', 'LEGENDS'), 'details', null) as Card],
   ])('says so instead of taking the page down: challenge %s', (_what, card) => {
      mount(<ChallengeCardEditor isOpen onOpenChange={noop} card={card} />);
      expect(screen.getByText(CANNOT_DISPLAY)).toBeTruthy();
   });
});
