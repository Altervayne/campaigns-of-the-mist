// @vitest-environment jsdom

// -- Library Imports --
import { Blob as NodeBlob } from 'node:buffer';

// -- Testing Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { DrawerItem } from '@/lib/types/drawer';
import type { MapNode, MapPoi, MapRegion } from '@/lib/types/map';
import type { PdfDocument } from '@/lib/types/pdf';

/* What each build deletes from a database every feature has written to. It never touches the data of a feature it lacks. */

const { toast } = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn() }) }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => {
   const t = (key: string) => key;
   return { useTranslation: () => ({ t }), initReactI18next: { type: '3rdParty', init: () => {} } };
});
vi.mock('@/components/organisms/dialogs/LegacyDataDialog', () => ({ LegacyDataDialog: () => null }));
vi.mock('@/components/organisms/dialogs/MigrationNoticeDialog', () => ({ MigrationNoticeDialog: () => null }));
vi.mock('@/components/mobile/onboarding/MobileOnboarding', () => ({ default: () => null }));
vi.mock('@/components/organisms/onboarding/DesktopOnboarding', () => ({ default: () => null }));
vi.mock('@/components/organisms/tutorial/TutorialRunner', () => ({ default: () => null }));
vi.mock('@/components/mobile/drawer/MobileFolderPicker', () => ({ default: () => null }));

const LISTS = {
   full: [() => import('./full'), () => import('./ui/full')],
   web: [() => import('./web'), () => import('./ui/web')],
   core: [() => import('./core'), () => import('./ui/core')],
} as const;

/** Loads a fresh copy of the app over the lists of `build`. */
async function loadApp(build: keyof typeof LISTS) {
   vi.resetModules();
   const [loadFeatures, loadFeatureUi] = LISTS[build];
   const { FEATURES } = await loadFeatures();
   vi.doMock('@features', () => ({ FEATURES }));
   // The interface parts load the tab store, which reads the list above.
   const { FEATURE_UI } = await loadFeatureUi();
   vi.doMock('@features/ui', () => ({ FEATURE_UI }));
   return {
      ...(await import('@/components/providers/AppStartManager')),
      ...(await import('@/hooks/drawer/useDrawerActionState')),
      ...(await import('@/hooks/useAssetGarbageCollection')),
      ...(await import('@/hooks/useDataSettingsActions')),
      ...(await import('@/lib/assets/assetGarbageCollector')),
      ...(await import('@/lib/character/ActiveCharacterStoreProvider')),
      ...(await import('@/lib/character/tabManagerStore')),
      ...(await import('@/lib/drawer/drawerDatabase')),
      MobileDrawerContextMenu: (await import('@/components/mobile/drawer/MobileDrawerContextMenu')).default,
   };
}

const row = (id: string, type: 'MAP' | 'PDF', name: string, content: object) =>
   ({ id, parentFolderId: 'root', order: 0, game: 'NEUTRAL', type, name, createdAt: 0, updatedAt: 0, content }) as unknown as DrawerItem & DrawerItemRecord;
const pdf = (id: string, coverAssetHash: string): PdfDocument => ({ id, title: id, assetHash: `bytes-${id}`, coverAssetHash, pageCount: 4, annotations: {} });
const MAP_ITEM = row('i-map', 'MAP', 'Atlas', { rootMapId: 'm1' });
const POINTERLESS_ITEM = row('i-lost', 'MAP', 'Lost', {});
const PDF_ITEM = row('i-pdf', 'PDF', 'Rules', pdf('saved', 'cover-saved-pdf'));

const COVERS = ['cover-place', 'cover-region', 'cover-saved-pdf', 'cover-working-pdf'];
/** Stored long before the grace window. */
const stored = { blob: new NodeBlob(['bytes']) as Blob, byteSize: 5, createdAt: 1 };
const sized = { ...stored, width: 8, height: 8 };
const TILESET = { status: 'ready' } as unknown as MapNode['tileset'];

describe.each([
   { build: 'full', hasPdf: true, hasMaps: true },
   { build: 'web', hasPdf: true, hasMaps: false },
   { build: 'core', hasPdf: false, hasMaps: false },
] as const)('the $build build', ({ build, hasPdf, hasMaps }) => {
   let app: Awaited<ReturnType<typeof loadApp>>;
   /** Every row stored, by table. The sweeps keep their dates in `meta`. */
   const everything = async () => Object.fromEntries(await Promise.all(
      app.drawerDatabase.tables.filter(({ name }) => name !== 'meta').map(async (table) => [table.name, await table.toArray()] as const),
   ));
   const keys = (table: 'assets' | 'mapAssets' | 'mapTiles' | 'pdfAssets') => app.drawerDatabase[table].toCollection().primaryKeys();

   // The first load transforms the whole app.
   beforeAll(async () => {
      vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
      vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
      // Over the cap, so the tiles of a closed map can go.
      Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => ({ usage: 1024 ** 3 }), persisted: async () => true, persist: async () => true } });
      app = await loadApp(build);
   }, 120_000);
   afterAll(() => {
      vi.doUnmock('@features');
      vi.doUnmock('@features/ui');
      vi.unstubAllGlobals();
      Reflect.deleteProperty(navigator, 'storage');
   });

   beforeEach(async () => {
      vi.clearAllMocks();
      const db = app.drawerDatabase;
      app.useTabManagerStore.setState({ openTabs: [], activeTabId: null });
      await Promise.all(db.tables.map((table) => table.clear()));
      await db.items.bulkPut([MAP_ITEM, POINTERLESS_ITEM, PDF_ITEM]);
      await db.maps.put({ id: 'm1', name: 'Atlas', parentMapId: null, order: 0, imageAssetHash: 'image-m1', dims: null, viewport: null, tileset: TILESET, createdAt: 1, updatedAt: 1 });
      // The older shape of a region, without its `target`.
      await db.mapRegions.put({ id: 'r1', parentMapId: 'm1', childMapId: 'm2', coverAssetHash: 'cover-region', shape: { kind: 'rect' }, createdAt: 1 } as unknown as MapRegion);
      await db.maps.put({ id: 'm2', name: 'Docks', parentMapId: 'm1', order: 0, imageAssetHash: null, dims: null, viewport: null, createdAt: 1, updatedAt: 1 });
      await db.mapPins.put({ id: 'poi-1', mapId: 'm1', kind: 'poi', name: 'Gate', x: 0, y: 0, coverAssetHash: 'cover-place', createdAt: 1, updatedAt: 1 } as MapPoi);
      await db.pdfDocs.put({ ...pdf('working', 'cover-working-pdf'), updatedAt: 1, drawerItemId: null, schemaVersion: 1 });
      await db.assets.bulkPut([...COVERS, 'orphan'].map((hash) => ({ ...sized, hash, mimeType: 'image/webp' })));
      await db.mapAssets.bulkPut(['image-m1', 'orphan'].map((hash) => ({ ...sized, hash, mime: 'image/webp' })));
      await db.mapTiles.bulkPut(['image-m1/ov', 'image-m1/0_0', 'orphan/ov'].map((key) => ({ ...stored, key, sourceHash: key.split('/')[0] })));
      await db.pdfAssets.bulkPut(['bytes-saved', 'bytes-working', 'orphan'].map((hash) => ({ ...stored, hash, mimeType: 'application/pdf' })));
   });
   afterEach(() => {
      cleanup();
      vi.restoreAllMocks();
   });

   describe.each([
      ['startup', async () => { render(<app.AppStartManagerProvider>{null}</app.AppStartManagerProvider>); }],
      ['the periodic tick', async () => {
         const setInterval = vi.spyOn(window, 'setInterval');
         renderHook(() => app.useAssetGarbageCollection());
         const [tick] = setInterval.mock.calls.find(([, delay]) => delay === app.PERIODIC_INTERVAL_MS)!;
         setInterval.mockRestore();
         (tick as () => void)();
      }],
      ['the manual reclaim', async () => {
         const { result } = renderHook(() => app.useDataSettingsActions());
         await act(() => result.current.handleReclaimImageSpace());
      }],
   ])('at %s', (_label, trigger) => {
      const sweep = async () => {
         await trigger();
         await waitFor(async () => expect(await keys('assets')).not.toContain('orphan'), { timeout: 4000 });
         await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
      };

      it('sweeps an image nothing uses and keeps every cover', async () => {
         await sweep();
         expect(await keys('assets')).toEqual(COVERS);
      });

      it('sweeps and trims the files of its own features only', async () => {
         const before = await everything();
         await sweep();
         expect(await keys('mapAssets')).toEqual(hasMaps ? ['image-m1'] : ['image-m1', 'orphan']);
         expect(await keys('mapTiles')).toEqual(hasMaps ? ['image-m1/ov'] : ['image-m1/0_0', 'image-m1/ov', 'orphan/ov']);
         expect(await keys('pdfAssets')).toEqual(hasPdf ? ['bytes-saved', 'bytes-working'] : ['bytes-saved', 'bytes-working', 'orphan']);

         const after = await everything();
         const swept = ['assets', ...(hasPdf ? ['pdfAssets'] : []), ...(hasMaps ? ['mapAssets', 'mapTiles', 'maps'] : [])];
         for (const table of Object.keys(before).filter((name) => !swept.includes(name))) expect(after[table], table).toEqual(before[table]);
      });

      it.each(['mapRegions', 'mapPins', 'pdfDocs', 'items'] as const)('sweeps no image when %s cannot be read', async (table) => {
         vi.spyOn(app.drawerDatabase[table], 'toArray').mockRejectedValue(new Error('unreadable'));
         vi.spyOn(console, 'error').mockImplementation(() => {});
         await trigger();
         await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
         expect(await keys('assets')).toEqual([...COVERS, 'orphan']);
      });
   });

   describe.each([
      ['desktop', async (item: DrawerItemRecord) => {
         const { result } = renderHook(() => app.useDrawerActionState(null));
         act(() => result.current.setActiveAction({ id: 'action', type: 'delete-item', target: item }));
         await act(() => result.current.handleConfirmAction());
         expect(result.current.activeAction).toBeNull();
      }],
      ['the phone', async (item: DrawerItemRecord) => {
         render(
            <app.ActiveCharacterStoreProvider>
               <app.MobileDrawerContextMenu isOpen onClose={() => {}} target={{ type: 'item', id: item.id, name: item.name }} />
            </app.ActiveCharacterStoreProvider>,
         );
         await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
         fireEvent.click(screen.getByText('Drawer.Actions.delete'));
         fireEvent.click(await screen.findByText('Drawer.Actions.confirmDelete'));
      }],
   ])('deleting a drawer item on %s', (surface, remove) => {
      const removeAndSettle = async (item: DrawerItemRecord) => {
         await remove(item);
         await waitFor(() => expect(toast.success.mock.calls.length + toast.error.mock.calls.length).toBe(1));
      };
      const itemIds = () => app.drawerDatabase.items.toCollection().primaryKeys();

      /** The phone menu does not offer what this build would refuse. */
      const offersNoDelete = async (item: DrawerItemRecord) => {
         render(
            <app.ActiveCharacterStoreProvider>
               <app.MobileDrawerContextMenu isOpen onClose={() => {}} target={{ type: 'item', id: item.id, name: item.name }} />
            </app.ActiveCharacterStoreProvider>,
         );
         await waitFor(() => expect(screen.queryByText('Drawer.Actions.delete')).toBeNull());
         expect(screen.getByText('Drawer.Actions.rename')).toBeTruthy();
      };

      it('takes a map with its whole tree, or refuses without maps', async () => {
         const openTabs = hasMaps && surface === 'desktop' ? [{ id: 'm1', type: 'map' as const, title: 'Atlas' }] : [];
         app.useTabManagerStore.setState({ openTabs, activeTabId: null });
         const before = await everything();
         if (!hasMaps && surface === 'the phone') {
            await offersNoDelete(MAP_ITEM);
            expect(await everything()).toEqual(before);
            return;
         }
         await removeAndSettle(MAP_ITEM);
         if (hasMaps) {
            expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.itemDeleted');
            expect(await itemIds()).toEqual(['i-lost', 'i-pdf']);
            for (const table of ['maps', 'mapRegions', 'mapPins'] as const) expect(await app.drawerDatabase[table].count(), table).toBe(0);
            expect(app.useTabManagerStore.getState().openTabs).toEqual([]);
         } else {
            expect(toast.error).toHaveBeenCalledWith('Notifications.drawer.actionFailed');
            expect(await everything()).toEqual(before);
         }
      });

      it('takes a map item that points at nothing, or refuses without maps', async () => {
         const before = await everything();
         if (!hasMaps && surface === 'the phone') {
            await offersNoDelete(POINTERLESS_ITEM);
            expect(await everything()).toEqual(before);
            return;
         }
         await removeAndSettle(POINTERLESS_ITEM);
         if (hasMaps) {
            expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.itemDeleted');
            expect(await itemIds()).toEqual(['i-map', 'i-pdf']);
            expect(await app.drawerDatabase.maps.count()).toBe(2);
         } else {
            expect(toast.error).toHaveBeenCalledWith('Notifications.drawer.actionFailed');
            expect(await everything()).toEqual(before);
         }
      });

      it('takes a pdf in every build', async () => {
         await removeAndSettle(PDF_ITEM);
         expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.itemDeleted');
         expect(await itemIds()).toEqual(['i-lost', 'i-map']);
      });
   });
});
