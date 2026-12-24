// @vitest-environment jsdom

// -- Testing Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Local Imports --
import { keptRow, MAP_ROW, NOTE_ROW, PDF_ROW, row, summaryOf, selectBuild, WORLD_ROW } from './unavailableFixtures';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { DrawerItem } from '@/lib/types/drawer';
import type { Build } from './unavailableFixtures';

/* Drawer items a build cannot open: what each surface says, what it offers, and that opening one writes nothing. */

const { toast } = vi.hoisted(() => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(() => 'loading'), dismiss: vi.fn() }),
}));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('@/lib/stores/characterStore', async (original) => ({
   ...(await original<object>()),
   useCharacterStore: (selector: (state: { character: null }) => unknown) => selector({ character: null }),
}));
vi.mock('@/components/mobile/drawer/MobileFolderPicker', () => ({ default: () => null }));
vi.mock('@/components/mobile/shared/MobileBottomSheet', () => ({ MobileBottomSheet: () => null }));

/** Loads a fresh copy of the app over the list of `build`. */
async function loadApp(build: Build) {
   await selectBuild(build);
   return {
      ...(await import('@dnd-kit/core')),
      ...(await import('@dnd-kit/sortable')),
      MobileDrawerItem: (await import('@/components/mobile/drawer/MobileDrawerItem')).default,
      MobileDrawerSearchResults: (await import('@/components/mobile/drawer/MobileDrawerSearchResults')).default,
      MobileDrawerContextMenu: (await import('@/components/mobile/drawer/MobileDrawerContextMenu')).default,
      ...(await import('@/components/molecules/drawer/DrawerCompactItemEntry')),
      ...(await import('@/components/molecules/drawer/DrawerItemEntry')),
      ...(await import('@/components/molecules/drawer/DrawerSearchResultCard')),
      ...(await import('@/components/molecules/drawer/DrawerSearchResultEntry')),
      ...(await import('@/components/organisms/drawer/DrawerItemPreview')),
      ...(await import('@/components/ui/tooltip')),
      ...(await import('@/hooks/character-sheet/dnd/dragEndDrawerRoutes')),
      ...(await import('@/hooks/character-sheet/dnd/dragEndTabRoutes')),
      ...(await import('@/lib/character/tabManagerStore')),
      ...(await import('@/lib/drawer/drawerDatabase')),
      ...(await import('@/lib/drawer/drawerMenuActions')),
      ...(await import('@/lib/drawer/unavailableReason')),
      ...(await import('@/lib/utils/drawer-icons')),
   };
}
type App = Awaited<ReturnType<typeof loadApp>>;

const nothing = () => {};
const t = ((key: string) => key) as never;

beforeAll(() => {
   vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
   vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: nothing, removeEventListener: nothing }));
   vi.stubGlobal('IntersectionObserver', class {
      private readonly notify: (entries: object[]) => void;
      constructor(notify: (entries: object[]) => void) { this.notify = notify; }
      observe(target: Element) { this.notify([{ isIntersecting: true, target }]); }
      unobserve() {}
      disconnect() {}
   });
});
afterAll(() => {
   vi.doUnmock('@features');
   vi.doUnmock('@features/ui');
   vi.unstubAllGlobals();
});

describe.each([
   { build: 'full', map: null, pdf: null },
   { build: 'web', map: 'maps', pdf: null },
   { build: 'core', map: 'maps', pdf: 'pdfs' },
] as const)('why the $build build cannot open something', ({ build, map, pdf }) => {
   let app: App;
   beforeAll(async () => { app = await loadApp(build); }, 120_000);

   it('judges an item by its type', () => {
      expect([MAP_ROW, PDF_ROW, NOTE_ROW, WORLD_ROW].map(({ type }) => app.itemUnavailableReason(type))).toEqual([map, pdf, null, 'newer']);
   });

   it.each([
      ['FULL_MAP', '1.0.0', map],
      ['FULL_MAP', '99.0.0', map ?? 'newer'],
      ['PDF', null, pdf],
      ['PDF', '99.0.0', pdf ?? 'newer'],
      ['NOTE', '99.0.0', 'newer'],
      ['WORLD', '1.0.0', 'newer'],
      // A container whose head reads may still open.
      ['FOLDER', '1.0.0', null],
   ] as const)('judges a kept %s of version %s', (sourceType, sourceVersion, reason) => {
      expect(app.recordUnavailableReason(keptRow(sourceType, sourceVersion))).toBe(reason);
   });

   it('judges a link target by its tab', () => {
      expect((['map', 'pdf', 'note'] as const).map(app.entityUnavailableReason)).toEqual([map, pdf, null]);
   });

   it('offers in its menu only what it can do', () => {
      const actions = (item: DrawerItem) => app.drawerItemMenuActions(item, { canOpenInWindow: false });
      expect(actions(MAP_ROW)).toEqual(map
         ? ['OPEN', 'RENAME', 'MOVE', 'TAGS']
         : ['RENAME', 'MOVE', 'TAGS', 'EXPORT', 'DELETE']);
      expect(actions(PDF_ROW)).toEqual([...(pdf ? ['OPEN'] : []), 'RENAME', 'MOVE', 'TAGS', 'EXPORT', 'DELETE']);
      expect(actions(WORLD_ROW)).toEqual(['RENAME', 'MOVE', 'TAGS', 'DELETE']);
   });

   it('names a type it does not know, with a plain file', () => {
      expect(app.getItemTypeNameKey(WORLD_ROW.type)).toBe('Drawer.Types.unknownItem');
      expect(app.getItemTypeLabelKey('LEGENDS', WORLD_ROW.type)).toBe('unknownItem');
      expect(app.getItemTypeIconComponent(WORLD_ROW.type).displayName).toBe('File');
   });
});

describe.each([
   { build: 'web', item: MAP_ROW, reason: 'maps', icon: 'lucide-map', menu: { export: false, delete: false, open: true } },
   { build: 'core', item: PDF_ROW, reason: 'pdfs', icon: 'lucide-file-type', menu: { export: true, delete: true, open: true } },
   { build: 'core', item: WORLD_ROW, reason: 'newer', icon: 'lucide-file', menu: { export: false, delete: true, open: false } },
   { build: 'full', item: WORLD_ROW, reason: 'newer', icon: 'lucide-file', menu: { export: false, delete: true, open: false } },
] as const)('a $item.type item in the $build build', ({ build, item, reason, icon, menu }) => {
   let app: App;
   beforeAll(async () => { app = await loadApp(build); }, 120_000);
   beforeEach(async () => {
      vi.clearAllMocks();
      app.useTabManagerStore.setState({ openTabs: [], activeTabId: null });
      await Promise.all(app.drawerDatabase.tables.map((table) => table.clear()));
      await app.drawerDatabase.items.put(item);
   });
   afterEach(cleanup);

   const everything = async () => Promise.all(app.drawerDatabase.tables.map((table) => table.toArray()));
   const mount = (node: ReactNode) => render(
      <app.TooltipProvider><app.DndContext><app.SortableContext items={[item.id]}>{node}</app.SortableContext></app.DndContext></app.TooltipProvider>,
   );

   const rowProps = { item: item as DrawerItemRecord & DrawerItem, parentFolderId: null, onRename: nothing, onDelete: nothing, onMove: nothing };
   const resultProps = { summary: summaryOf(item), onJumpTo: nothing, onRename: nothing, onMove: nothing, onDelete: nothing };
   const phoneProps = { item, onLongPress: nothing, isLeftHanded: false };
   const rows: [string, () => ReactNode, boolean][] = [
      ['a card in the Drawer', () => <app.DrawerItemEntry {...rowProps} />, true],
      ['a row in the Drawer', () => <app.DrawerCompactItemEntry {...rowProps} />, false],
      ['a found card', () => <app.DrawerSearchResultCard {...resultProps} />, true],
      ['a found row', () => <app.DrawerSearchResultEntry {...resultProps} />, false],
      ['a card on the phone', () => <app.MobileDrawerItem {...phoneProps} isCompact={false} />, true],
      ['a row on the phone', () => <app.MobileDrawerItem {...phoneProps} isCompact />, false],
   ];

   it.each(rows)('says why on %s, opens nothing and writes nothing', async (_label, node, hasArt) => {
      const before = await everything();
      const { container } = mount(node());
      const line = await waitFor(() => {
         const shown = screen.getByText(`Unavailable.${reason}`);
         expect(shown.closest('[role="button"]')).not.toBeNull();
         return shown;
      });
      expect(screen.queryByText('Drawer.Types.unavailablePreview')).toBeNull();
      if (hasArt) expect(line.parentElement!.querySelector('svg')!.classList.contains(icon)).toBe(true);

      fireEvent.click(line);
      fireEvent.keyDown(line.closest('[role="button"]')!, { key: 'Enter', code: 'Enter' });
      expect(toast.mock.calls).toEqual([[`Unavailable.itemToast.${reason}`], [`Unavailable.itemToast.${reason}`]]);
      expect(toast.error).not.toHaveBeenCalled();
      expect(container.querySelector('[role="status"]:not([id^="Dnd"])')).toBeNull();
      expect(await everything()).toEqual(before);
   });

   it('says why in a phone search', () => {
      mount(<app.MobileDrawerSearchResults isSearching={false} results={[summaryOf(item)]} onOpenResultMenu={nothing} />);
      expect(screen.getByText(`Unavailable.${reason}`)).toBeTruthy();
   });

   it('offers in the phone menu only what it can do', async () => {
      render(<app.MobileDrawerContextMenu isOpen onClose={nothing} target={{ id: item.id, name: item.name, type: 'item' }} position={{ x: 0, y: 0 }} />);
      await waitFor(() => {
         expect(screen.queryByText('Drawer.Actions.open') !== null).toBe(menu.open);
         expect(screen.queryByText('Drawer.Actions.export') !== null).toBe(menu.export);
         expect(screen.queryByText('Drawer.Actions.delete') !== null).toBe(menu.delete);
      });
      expect(screen.getByText('Drawer.Actions.rename')).toBeTruthy();
      expect(screen.getByText('Common.move')).toBeTruthy();
      expect(screen.getByText('Drawer.Actions.tags')).toBeTruthy();
   });

   it.each(['main-character-drop-zone', 'tab-strip-drop-zone', 'board-drop-zone', 'card-drop-zone', null])('says why when dropped on %s', async (zone) => {
      const before = await everything();
      const deps = { ...app.useTabManagerStore.getState().actions, contractIfExpanded: vi.fn(), tNotifications: t, character: null } as never;
      const event = { active: { id: item.id, data: { current: { item } } }, over: null } as never;
      const handled = zone
         ? app.routeDrawerDrag(event, { over: { id: zone }, activeType: 'drawer-item', overType: '', overIdStr: zone } as never, deps)
         : app.routeGenerousTabLane(event, { wasOverTabLane: true, dragKind: 'drawer-openable' } as never, deps);
      expect(handled).toBe(true);
      expect(toast).toHaveBeenCalledExactlyOnceWith(`Unavailable.itemToast.${reason}`);
      expect(app.useTabManagerStore.getState()).toMatchObject({ openTabs: [], activeTabId: null });
      expect(await everything()).toEqual(before);
   });
});

describe.each([
   { build: 'web', kept: keptRow('FULL_MAP', '99.0.0'), line: 'Unavailable.maps', icon: 'lucide-map' },
   { build: 'core', kept: keptRow('PDF', null), line: 'Unavailable.pdfs', icon: 'lucide-file-type' },
   { build: 'full', kept: keptRow('NOTE', '99.0.0'), line: 'Unavailable.newer', icon: 'lucide-file' },
   { build: 'full', kept: keptRow('FULL_MAP', '1.0.0'), line: 'Drawer.Types.keptMayOpen', icon: 'lucide-file' },
   { build: 'full', kept: keptRow('PDF', '1.0.0'), line: 'Drawer.Types.keptAsIs', icon: 'lucide-file' },
] as const)('a kept file in the $build build, saying $line', ({ build, kept, line, icon }) => {
   let app: App;
   beforeAll(async () => { app = await loadApp(build); }, 120_000);
   beforeEach(async () => {
      await Promise.all(app.drawerDatabase.tables.map((table) => table.clear()));
      await app.drawerDatabase.items.put(kept);
      await app.drawerDatabase.keptFiles.put({ hash: 'h', blob: new Blob(['abc']), byteSize: 3, createdAt: 1 });
   });
   afterEach(cleanup);

   it('shows its line and icon', async () => {
      render(<app.TooltipProvider><app.DrawerItemPreview item={kept} /></app.TooltipProvider>);
      const shown = await screen.findByText(line);
      expect(shown.parentElement!.querySelector('svg')!.classList.contains(icon)).toBe(true);
   });

   it('says when its file is missing', async () => {
      await app.drawerDatabase.keptFiles.clear();
      render(<app.TooltipProvider><app.DrawerItemPreview item={kept} /></app.TooltipProvider>);
      expect(await screen.findByText('Drawer.Types.keptFileMissing')).toBeTruthy();
   });
});

describe('the full build', () => {
   let app: App;
   beforeAll(async () => { app = await loadApp('full'); }, 120_000);
   afterEach(cleanup);

   it.each([MAP_ROW, PDF_ROW, row('i-note', 'NOTE', 'Session', { id: 'n1', title: 'Session', body: '' })])('says nothing of a $type item', (item) => {
      vi.clearAllMocks();
      render(
         <app.TooltipProvider><app.DndContext><app.SortableContext items={[item.id]}>
            <app.DrawerCompactItemEntry item={item} />
         </app.SortableContext></app.DndContext></app.TooltipProvider>,
      );
      fireEvent.click(screen.getByText(item.name));
      expect(screen.queryByText(/^Unavailable\./)).toBeNull();
      expect(toast).not.toHaveBeenCalled();
   });
});
