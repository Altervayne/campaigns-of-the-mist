// @vitest-environment jsdom

// -- Testing Imports --
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

const gate = { canHost: true, deviceType: 'desktop', tutorials: 1 };
vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string, params?: object) => (params ? `${key}${JSON.stringify(params)}` : key) }),
}));
vi.mock('@/hooks/elementWindow/useCanHostElementWindows', () => ({ useCanHostElementWindows: () => gate.canHost }));
vi.mock('@/hooks/useThemeMode', () => ({ useThemeMode: () => ({ setMode: () => {} }) }));
vi.mock('@/hooks/useDeviceType', async (importOriginal) => ({
   ...(await importOriginal<object>()),
   useDeviceType: () => ({ deviceType: gate.deviceType }),
}));
vi.mock('@/lib/tutorial/definitions', async (importOriginal) => ({
   ...(await importOriginal<object>()),
   getTutorialsForPlatform: () => Array.from({ length: gate.tutorials }),
}));

import { useCommandPaletteActions } from './useCommandPaletteActions';
import { hasItemFeature } from '@/features/itemFeature';
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { getOrCreateBoardInstance, setActiveBoardInstance, disposeBoardInstance } from '@/lib/board/boardStoreRegistry';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';
import { getOrCreateInstance, disposeInstance } from '@/lib/character/characterStoreRegistry';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { ActiveNoteStoreContext } from '@/lib/notes/ActiveNoteStoreContext';
import { ActivePdfStoreContext } from '@/lib/pdf/ActivePdfStoreContext';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useMapStore } from '@/lib/stores/mapStore';
import { createNoteStore } from '@/lib/stores/noteStore';
import { createPdfStore } from '@/lib/stores/pdfStore';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

// -- Type Imports --
import type { ElementType, ReactNode } from 'react';
import type { CommandAction, ScopedCommand } from './useCommandPaletteActions';
import type { TabType } from '@/lib/workspaceKind/tabTypes';
import type { BoardItem } from '@/lib/types/board';
import type { Card, Character } from '@/lib/types/character';
import type { GameSystem } from '@/lib/types/common';
import type { PdfDocument } from '@/lib/types/pdf';

/*
 * The full command list in every state that adds or removes an entry: the order of the ids per state, and
 * each distinct command record seen across them. Also pins how often the hook renders on store changes.
 */

interface Scenario {
   /** Open tab kinds; the first is active unless `atMenu`. */
   tabs?: TabType[];
   atMenu?: boolean;
   /** `null` for no character. */
   game?: GameSystem | null;
   portrait?: boolean;
   /** The active workspace's item is linked to the drawer. */
   saved?: boolean;
   annotated?: boolean;
   noPdfInstance?: boolean;
   selectedRegion?: boolean;
   extractable?: boolean;
   viewLocked?: boolean;
   canHost?: boolean;
   tutorialRunning?: boolean;
   tutorials?: number;
   windows?: number;
   boardSelection?: boolean;
}

const SCENARIOS: Record<string, Scenario> = {
   'menu, empty': { game: null },
   'menu, tabs open and none active': { tabs: ['character', 'board'], atMenu: true },
   'character': { tabs: ['character'] },
   'character, no character': { tabs: ['character'], game: null },
   'character, neutral game': { tabs: ['character'], game: 'NEUTRAL' },
   'character, otherscape': { tabs: ['character'], game: 'OTHERSCAPE' },
   'character, city of mist': { tabs: ['character'], game: 'CITY_OF_MIST' },
   'character, has portrait': { tabs: ['character'], portrait: true },
   'character, saved': { tabs: ['character'], saved: true },
   'character, two tabs': { tabs: ['character', 'board'] },
   'board': { tabs: ['board'] },
   'board, saved': { tabs: ['board'], saved: true },
   'board, one item selected': { tabs: ['board'], boardSelection: true },
   'note': { tabs: ['note'] },
   'note, saved': { tabs: ['note'], saved: true },
   'pdf': { tabs: ['pdf'] },
   'pdf, saved': { tabs: ['pdf'], saved: true },
   'pdf, annotated': { tabs: ['pdf'], annotated: true },
   'pdf, no instance': { tabs: ['pdf'], noPdfInstance: true },
   'map': { tabs: ['map'] },
   'map, region selected': { tabs: ['map'], selectedRegion: true },
   'map, extractable region selected': { tabs: ['map'], selectedRegion: true, extractable: true },
   'map, region selected and view locked': { tabs: ['map'], selectedRegion: true, extractable: true, viewLocked: true },
   'no tutorials': { tutorials: 0 },
   'windows cannot be hosted': { tabs: ['character'], canHost: false, windows: 2 },
   'tutorial running': { tabs: ['character'], tutorialRunning: true, windows: 2 },
   'one window': { tabs: ['character'], windows: 1 },
   'two windows': { tabs: ['board'], windows: 2, boardSelection: true },
};

const stores = () => ({
   character: getOrCreateInstance('palette-character'),
   board: getOrCreateBoardInstance('palette-board'),
   note: createNoteStore(),
   pdf: createPdfStore(),
});

const trackerItem: BoardItem = {
   id: 'a',
   kind: 'tracker',
   x: 0,
   y: 0,
   width: 10,
   height: 10,
   z: 0,
   content: { kind: 'tracker', mode: 'copy', data: { id: 't', name: 'x', trackerType: 'STATUS', tiers: [] } },
};

const openWindow = (itemId: string) =>
   useElementWindowStore.getState().actions.open({ kind: 'drawerItem', itemId }, { label: itemId });

/** Seeds every store for a scenario and renders the hook inside the active instances' providers. */
function render(scenario: Scenario) {
   const { tabs = [], atMenu = false, game = 'LEGENDS', saved = false } = scenario;
   const activeKind = atMenu ? undefined : tabs[0];
   const { character, board, note, pdf } = stores();
   const drawerItemId = saved ? 'item' : undefined;

   gate.canHost = scenario.canHost ?? true;
   gate.tutorials = scenario.tutorials ?? 1;
   useTutorialStore.setState({ activeTutorialId: scenario.tutorialRunning ? 'running' : null });
   useElementWindowStore.getState().actions.closeAll();
   for (let index = 0; index < (scenario.windows ?? 0); index += 1) openWindow(`window-${index}`);

   const openTabs = tabs.map((type, index) => ({ id: `tab-${index}`, type }));
   useTabManagerStore.setState({ openTabs, activeTabId: activeKind ? 'tab-0' : null });

   const cards = scenario.portrait ? [{ id: 'p', cardType: 'IMAGE_CARD' } as unknown as Card] : [];
   character.setState({ character: game === null ? null : ({ id: 'c', game, cards, drawerItemId } as unknown as Character) });
   board.setState({ drawerItemId: saved ? 'item' : null, items: { a: trackerItem }, selectedIds: new Set(scenario.boardSelection ? ['a'] : []) });
   setActiveBoardInstance(activeKind === 'board' ? 'palette-board' : null);
   note.setState({ drawerItemId: saved ? 'item' : null });
   const annotations = scenario.annotated ? { a: {} } : {};
   pdf.setState({ drawerItemId: saved ? 'item' : null, doc: { title: 'x', annotations } as unknown as PdfDocument });

   useMapStore.setState({
      selectedRegionId: scenario.selectedRegion ? 'region' : null,
      extractableRegionIds: scenario.extractable ? ['region'] : [],
      viewLocked: scenario.viewLocked ?? false,
   });

   const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(ActiveCharacterStoreContext.Provider, { value: character },
         createElement(ActiveBoardStoreContext.Provider, { value: activeKind === 'board' ? board : null },
            createElement(ActiveNoteStoreContext.Provider, { value: activeKind === 'note' ? note : null },
               createElement(ActivePdfStoreContext.Provider, { value: activeKind === 'pdf' && !scenario.noPdfInstance ? pdf : null }, children))));

   const noop = () => {};
   const counter = { renders: 0 };
   const hook = renderHook(() => {
      counter.renders += 1;
      return useCommandPaletteActions({ onToggleEditMode: noop, onToggleDrawer: noop, onOpenSettings: noop, onImportFile: noop, onExportNoteMarkdown: noop, onCreateChallenge: noop, onCreateJournal: noop });
   }, { wrapper });
   return { hook, counter, character };
}

const iconName = (icon: ElementType) => (icon as { displayName?: string }).displayName ?? 'unnamed';

const record = (command: CommandAction) => {
   const { id, label, group, keywords, pageId, action, icon } = command;
   const { scope } = command as ScopedCommand;
   return [id, scope, label, group, keywords?.join(',') ?? '-', pageId ?? '-', action ? 'action' : '-', iconName(icon)].join(' | ');
};

beforeEach(() => {
   gate.deviceType = 'desktop';
});

afterEach(() => {
   cleanup();
   useElementWindowStore.getState().actions.closeAll();
   setActiveBoardInstance(null);
   disposeBoardInstance('palette-board');
   disposeInstance('palette-character');
});

describe.runIf(hasItemFeature('MAP'))('useCommandPaletteActions', () => {
   it('lists the same commands in the same order in every state', () => {
      const orders: Record<string, string> = {};
      const records = new Set<string>();
      for (const [name, scenario] of Object.entries(SCENARIOS)) {
         const { hook } = render(scenario);
         const commands = hook.result.current;
         const ids = commands.map((command) => command.id);
         expect(new Set(ids).size, name).toBe(ids.length);
         orders[name] = ids.join(' ');
         commands.forEach((command) => records.add(record(command)));
         hook.unmount();
      }
      expect(orders).toMatchSnapshot('order');
      expect([...records]).toMatchSnapshot('records');
   });

   it('renders only for the store slices it reads', () => {
      const { counter, character } = render({ tabs: ['map', 'character'] });
      const renders: Record<string, number> = { mount: counter.renders };
      const measure = (name: string, change: () => void) => {
         const before = counter.renders;
         act(change);
         renders[name] = counter.renders - before;
      };

      measure('unrelated tab state', () => useTabManagerStore.setState({ pendingCloseTabId: 'tab-0' }));
      measure('unrelated map state', () => useMapStore.setState({ brokenLinkRegionIds: ['x'] }));
      measure('region selected', () => useMapStore.setState({ selectedRegionId: 'region' }));
      measure('view locked', () => useMapStore.setState({ viewLocked: true }));
      measure('window opened', () => openWindow('a'));
      measure('character changed', () => character.setState((state) => ({ character: { ...state.character!, name: 'y' } })));
      measure('active tab changed', () => useTabManagerStore.setState({ activeTabId: 'tab-1' }));

      expect(renders).toMatchInlineSnapshot(`
        {
          "active tab changed": 1,
          "character changed": 1,
          "mount": 1,
          "region selected": 1,
          "unrelated map state": 0,
          "unrelated tab state": 0,
          "view locked": 1,
          "window opened": 1,
        }
      `);
   });
});
