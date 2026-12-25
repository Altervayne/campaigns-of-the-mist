// @vitest-environment jsdom

// -- Testing Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { DrawerItem } from '@/lib/types/drawer';
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';

/* What the interface offers in each build: everything of the features it has, nothing of the others. */

vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));

const LISTS = {
   full: [() => import('../full'), () => import('./full')],
   web: [() => import('../web'), () => import('./web')],
   core: [() => import('../core'), () => import('./core')],
} as const;
type Build = keyof typeof LISTS;

/** Loads a fresh copy of the app over the lists of `build`. */
async function loadApp(build: Build) {
   vi.resetModules();
   // One of the lists is what `@features` stands for, so the mocks of the build before would answer for it.
   vi.doUnmock('@features');
   vi.doUnmock('@features/ui');
   const [loadFeatures, loadFeatureUi] = LISTS[build];
   const { FEATURES } = await loadFeatures();
   vi.doMock('@features', () => ({ FEATURES }));
   // The interface parts load the tab store, which reads the list above.
   const { FEATURE_UI } = await loadFeatureUi();
   vi.doMock('@features/ui', () => ({ FEATURE_UI }));
   return {
      FEATURES,
      FEATURE_UI,
      ...(await import('@/components/molecules/TabTypeChooser')),
      ...(await import('@/components/organisms/dialogs/settings/DesktopTutorialList')),
      ...(await import('@/components/organisms/drawer/DrawerItemPreview')),
      ...(await import('@/components/organisms/sidebar/SidebarHeader')),
      ...(await import('@/components/organisms/tabs/Tab')),
      ...(await import('@/components/organisms/tabs/TabDragPreview')),
      ...(await import('@/components/providers/FeatureProviders')),
      ...(await import('@/components/ui/tooltip')),
      ...(await import('@/hooks/character-sheet/buildDragIdentity')),
      ...(await import('@/hooks/sidebar/useSidebarBindings')),
      ...(await import('@/hooks/useActiveWorkspaceDrawerItemId')),
      ...(await import('@/hooks/useCommandPaletteActions')),
      ...(await import('@/hooks/useFeatureDocuments')),
      ...(await import('@/lib/character/ActiveCharacterStoreProvider')),
      ...(await import('@/lib/character/characterStoreRegistry')),
      ...(await import('@/lib/character/tabManagerStore')),
      ...(await import('@/lib/stores/appSettingsStore')),
      ...(await import('@/lib/tutorial/definitions')),
      ...(await import('@/lib/tutorial/runTutorialAction')),
   };
}

const noop = () => {};
const PALETTE_ARGS = { onToggleEditMode: noop, onToggleDrawer: noop, onOpenSettings: noop, onImportFile: noop, onExportNoteMarkdown: noop, onCreateChallenge: noop, onCreateJournal: noop };
const SIDEBAR_ARGS = { pickFile: noop, isEditing: false, onToggleEditing: noop, onExportNoteMarkdown: noop, onImportNoteMarkdownFile: async () => {} };

const MAP_ITEM = { id: 'i-map', name: 'Atlas', game: 'NEUTRAL', type: 'MAP', content: { rootMapId: 'm1' } } as DrawerItem;
const PDF_ITEM = { id: 'i-pdf', name: 'Rules', game: 'NEUTRAL', type: 'PDF', content: { id: 'p1', title: 'Rules', assetHash: '', coverAssetHash: null, pageCount: 4 } } as unknown as DrawerItem;

beforeAll(() => {
   vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
   vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: noop, removeEventListener: noop }));
   vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(cleanup);
afterAll(() => {
   vi.doUnmock('@features');
   vi.doUnmock('@features/ui');
   vi.unstubAllGlobals();
});

describe.each([
   { build: 'full', types: ['pdf', 'map'] },
   { build: 'web', types: ['pdf'] },
   { build: 'core', types: [] },
] as const)('the $build build', ({ build, types }) => {
   const hasPdf = (types as readonly string[]).includes('pdf');
   const hasMaps = (types as readonly string[]).includes('map');
   let app: Awaited<ReturnType<typeof loadApp>>;

   // The first load transforms the whole app.
   beforeAll(async () => { app = await loadApp(build); }, 120_000);
   beforeEach(() => app.useTabManagerStore.setState({ openTabs: [], activeTabId: null }));

   const showTab = (type: 'map' | 'pdf') => app.useTabManagerStore.setState({ openTabs: [{ id: 't1', type, title: 'Named' }], activeTabId: 't1' });
   const wrapper = ({ children }: { children: ReactNode }) => (
      <app.ActiveCharacterStoreProvider><app.FeatureProviders>{children}</app.FeatureProviders></app.ActiveCharacterStoreProvider>
   );

   it('adds an interface to each feature with tabs', () => {
      expect(app.FEATURE_UI.map(({ type }) => type)).toEqual(types);
      expect(app.FEATURES.map(({ kind }) => kind.type)).toEqual(types);
   });

   it('offers the workspaces it can open, in order', () => {
      render(<app.TabTypeChooser />);
      const offered = screen.getAllByText(/^Tabs\.newTabDialog\.new(Board|Note|Pdf|Map)Title$/).map((title) => title.textContent);
      expect(offered).toEqual(['Board', 'Note', ...(hasPdf ? ['Pdf'] : []), ...(hasMaps ? ['Map'] : [])].map((name) => `Tabs.newTabDialog.new${name}Title`));
   });

   it.each([['map', hasMaps], ['pdf', hasPdf]] as const)('lists the %s commands only with the feature', (type, present) => {
      showTab(type);
      const { result } = renderHook(() => app.useCommandPaletteActions(PALETTE_ARGS), { wrapper });
      const scopes = new Set(result.current.map((command) => (command as ScopedCommand).scope));
      expect([...scopes].sort()).toEqual(present ? ['global', type].sort() : ['global']);
      expect(result.current.some(({ id }) => id === (type === 'map' ? 'newMap' : 'importPdf'))).toBe(present);
   });

   it('teaches only what it has, and leaves the progress of the rest alone', () => {
      const ids = app.getTutorialsForPlatform('desktop').map(({ id }) => id);
      expect(ids.filter((id) => id.includes('maps'))).toHaveLength(hasMaps ? 1 : 0);
      expect(ids).toHaveLength(hasMaps ? 9 : 8);
      expect(app.getTutorialDefinition('desktop.maps') !== null).toBe(hasMaps);

      app.useAppSettingsStore.setState({ completedTutorials: ['desktop.maps'] });
      render(<app.DesktopTutorialList />);
      expect(screen.queryAllByLabelText('TutorialsDialog.status.done')).toHaveLength(hasMaps ? 1 : 0);
      expect(screen.queryByText('TutorialsDialog.resetProgress') !== null).toBe(hasMaps);
      expect(app.useAppSettingsStore.getState().completedTutorials).toEqual(['desktop.maps']);
   });

   it('resets the progress of every tutorial it has, and no other', () => {
      app.useAppSettingsStore.setState({ completedTutorials: ['desktop.board', 'desktop.maps', 'mobile.nav'] });
      render(<app.DesktopTutorialList />);
      fireEvent.click(screen.getByText('TutorialsDialog.resetProgress'));
      expect(app.useAppSettingsStore.getState().completedTutorials).toEqual(hasMaps ? [] : ['desktop.maps']);
   });

   it('runs a map action only with maps', async () => {
      await app.runTutorialAction({ type: 'map', action: { kind: 'setTool', tool: 'poi' } });
      if (hasMaps) expect((await import('@/lib/stores/mapStore')).useMapStore.getState().tool).toBe('poi');
   });

   it.each([['map', MAP_ITEM, hasMaps], ['pdf', PDF_ITEM, hasPdf]] as const)('draws a %s drawer item, saying why without the feature', async (type, item, present) => {
      const before = structuredClone(item);
      const { container } = render(<app.TooltipProvider><app.DrawerItemPreview item={item} /></app.TooltipProvider>);
      await act(async () => {});
      expect(screen.getAllByText(item.name).length).toBeGreaterThan(0);
      expect(screen.queryByText(`Unavailable.${type}s`) === null).toBe(present);
      expect(screen.queryByText('Drawer.Types.unavailablePreview')).toBeNull();
      if (!present) expect(container.querySelector('[role="status"]')).toBeNull();
      expect(item).toEqual(before);
   });

   it.each([['map', hasMaps], ['pdf', hasPdf]] as const)('draws the chrome of a %s tab only with the feature', (type, present) => {
      const tab = { id: 't1', type, title: 'Named' };
      showTab(type);
      const dragged = render(<app.TabDragPreview tab={tab} />);
      expect(dragged.container.childElementCount > 0).toBe(present);
      cleanup();

      const header = render(<app.SidebarHeader isCollapsed={false} activeWindow={type === 'map' ? 'MAP' : 'PDF'} onToggleCollapse={noop} />, { wrapper });
      expect(header.container.querySelectorAll('button').length > 0).toBe(present);
      if (!present) expect(app.Tab({ tab, isActive: true })).toBeUndefined();
   });

   if (hasPdf) it('names a dragged pdf after its document', () => {
      showTab('pdf');
      const { container } = render(<>{app.buildDragIdentity({ kind: 'tab', active: { id: 't1' } as never, untitledLabel: 'Untitled' })}</>);
      expect(container.textContent).toBe('Untitled');
      expect(app.getCharacterInstanceIds()).toEqual([]);
   });

   if (hasMaps) it('names a dragged map after its document, or after its tab when it is not the active one', async () => {
      const { useMapStore } = await import('@/lib/stores/mapStore');
      const pill = () => render(<>{app.buildDragIdentity({ kind: 'tab', active: { id: 't1' } as never, untitledLabel: 'Untitled' })}</>).container;
      showTab('map');
      const cold = pill();
      expect(cold.textContent).toBe('Named');
      expect(cold.querySelector('.lucide-map')).not.toBeNull();

      useMapStore.setState({ activeMapId: 't1', map: { name: 'Renamed' } as never });
      expect(pill().textContent).toBe('Renamed');
      useMapStore.setState({ activeMapId: null, map: null });
      expect(app.getCharacterInstanceIds()).toEqual([]);
   });

   it('binds the sidebar commands of its own kinds', () => {
      const { result } = renderHook(() => app.useSidebarBindings(SIDEBAR_ARGS), { wrapper });
      expect(Object.keys(result.current.bindings)).toEqual(['character', 'board', 'note', ...types]);
      expect(result.current.dialogs.map(({ id }) => id).slice(4)).toEqual(hasMaps ? ['map.updateFromFile'] : []);
   });

   it('reads the active document of its features', () => {
      showTab('pdf');
      const { result } = renderHook(() => {
         const features = app.useFeatureDocuments();
         return { features, itemId: app.useActiveWorkspaceDrawerItemId({ note: null, board: null, features }) };
      }, { wrapper });
      expect(result.current).toEqual({
         features: { ...(hasPdf && { pdf: { drawerItemId: null } }), ...(hasMaps && { map: null }) },
         itemId: null,
      });
   });
});
