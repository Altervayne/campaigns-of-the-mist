// @vitest-environment jsdom

// -- Library Imports --
import { Blob as NodeBlob } from 'node:buffer';

// -- Testing Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { ChangeEvent } from 'react';
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { DrawerItem } from '@/lib/types/drawer';
import type { MapPoi } from '@/lib/types/map';
import type { PdfDocument } from '@/lib/types/pdf';

/* Files, drawer items and links of a feature in each build. Without the feature they are left as they are. */

const { toast, parsePdfFile, downloads } = vi.hoisted(() => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(() => 'loading') }),
   parsePdfFile: vi.fn(),
   downloads: [] as { name: string; blob: Blob }[],
}));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string) => key }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('@/lib/pdf/parsePdf', () => ({ parsePdfFile }));

const LISTS = {
   full: [() => import('./full'), () => import('./ui/full')],
   web: [() => import('./web'), () => import('./ui/web')],
   core: [() => import('./core'), () => import('./ui/core')],
} as const;

/** Loads a fresh copy of the app over the lists of `build`. */
async function loadApp(build: keyof typeof LISTS) {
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
      ...(await import('@/components/molecules/links/LinkTargetList')),
      ...(await import('@/hooks/character-sheet/dnd/dragEndDrawerRoutes')),
      ...(await import('@/hooks/character-sheet/dnd/dragEndTabRoutes')),
      ...(await import('@/hooks/drawer/useDrawerFileImport')),
      ...(await import('@/lib/backup/fullBackup')),
      ...(await import('@/lib/character/tabManagerStore')),
      ...(await import('@/lib/config')),
      ...(await import('@/lib/drawer/drawerDatabase')),
      ...(await import('@/lib/drawer/drawerMenuActions')),
      ...(await import('@/lib/drawer/exportDrawerItem')),
      ...(await import('@/lib/portals/linkMetadata')),
      ...(await import('@/lib/utils/export-import')),
   };
}

const t = ((key: string) => key) as never;
const HASH = 'a'.repeat(64);
const ink = { id: 'ink-1', kind: 'ink' as const, page: 1, color: '#fff', createdAt: 1, points: [0.1, 0.1], width: 0.01 };
const mapRow = { id: 'm1', name: 'Atlas', parentMapId: null, order: 0, imageAssetHash: HASH, dims: null, viewport: null, createdAt: 1, updatedAt: 1 };
const pdf: PdfDocument = { id: 'p1', title: 'Rules', assetHash: HASH, coverAssetHash: null, pageCount: 4, annotations: { 'ink-1': ink } };
const row = (id: string, type: 'MAP' | 'PDF' | 'NOTE' | 'KEPT_FILE', name: string, content: object) =>
   ({ id, parentFolderId: 'root', order: 0, game: 'NEUTRAL', type, name, createdAt: 0, updatedAt: 0, content }) as unknown as DrawerItem & DrawerItemRecord;
const MAP_ITEM = row('i-map', 'MAP', 'Atlas', { rootMapId: 'm1' });
const PDF_ITEM = row('i-pdf', 'PDF', 'Rules', pdf);
const KEPT_ITEM = row('i-kept', 'KEPT_FILE', 'World', { sourceType: 'WORLD', sourceVersion: '9.0.0', payloadHash: HASH, byteSize: 5, fileName: 'World.cotm' });
const mapAssets = { [HASH]: { mimeType: 'image/webp', width: 8, height: 8, base64: btoa('image') } };

beforeAll(() => {
   vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
   vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
   Element.prototype.scrollIntoView = () => {};
   // jsdom's `File` cannot read its own bytes.
   File.prototype.arrayBuffer = async () => new Uint8Array([37, 80, 68, 70]).buffer;
   const urls: Blob[] = [];
   URL.createObjectURL = (blob) => `blob:${urls.push(blob as Blob) - 1}`;
   URL.revokeObjectURL = () => {};
   HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, blob: urls[Number(this.href.slice(5))] }); };
});
afterAll(() => {
   vi.doUnmock('@features');
   vi.doUnmock('@features/ui');
   vi.unstubAllGlobals();
});

describe.each([
   { build: 'full', hasPdf: true, hasMaps: true },
   { build: 'web', hasPdf: true, hasMaps: false },
   { build: 'core', hasPdf: false, hasMaps: false },
] as const)('the $build build', ({ build, hasPdf, hasMaps }) => {
   let app: Awaited<ReturnType<typeof loadApp>>;
   /** Every row stored, by table. */
   const everything = async () => Object.fromEntries(await Promise.all(app.drawerDatabase.tables.map(async (table) => [table.name, await table.toArray()] as const)));

   // The first load transforms the whole app.
   beforeAll(async () => { app = await loadApp(build); }, 120_000);
   beforeEach(async () => {
      vi.clearAllMocks();
      vi.spyOn(console, 'error').mockImplementation(() => {});
      downloads.length = 0;
      parsePdfFile.mockResolvedValue({ pageCount: 4, title: 'Rules', coverBlob: null });
      app.useTabManagerStore.setState({ openTabs: [], activeTabId: null });
      await Promise.all(app.drawerDatabase.tables.map((table) => table.clear()));
      await app.drawerDatabase.items.bulkPut([MAP_ITEM, PDF_ITEM, row('i-note', 'NOTE', 'Session', { id: 'n1', title: 'Session', body: '' })]);
      await app.drawerDatabase.maps.put(mapRow);
   });
   afterEach(() => {
      cleanup();
      vi.restoreAllMocks();
   });

   describe('importing into the Drawer', () => {
      const importFile = async (file: File) => {
         const { result } = renderHook(() => app.useDrawerFileImport(null));
         await act(() => result.current.handleFileSelected({ target: { files: [file] } } as unknown as ChangeEvent<HTMLInputElement>));
         await waitFor(() => expect(toast.success.mock.calls.length + toast.error.mock.calls.length).toBe(1), { timeout: 4000 });
      };

      it('takes a pdf with the reader, and keeps it as is without', async () => {
         const before = await everything();
         await importFile(new File(['%PDF-1.7'], 'Rules.pdf'));
         if (hasPdf) {
            expect(toast.loading).toHaveBeenCalledWith('Notifications.pdf.importing');
            expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.importSuccess', { id: 'loading' });
            expect((await app.drawerDatabase.items.toArray()).filter(({ type }) => type === 'PDF')).toHaveLength(2);
            expect(await app.drawerDatabase.pdfAssets.count()).toBe(1);
         } else {
            expect(toast.loading).not.toHaveBeenCalled();
            expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.fileKept');
            const { items, keptFiles, ...rest } = await everything();
            const { items: itemsBefore, keptFiles: _none, ...restBefore } = before;
            expect(rest).toEqual(restBefore);
            expect(items).toHaveLength(itemsBefore.length + 1);
            expect(items).toContainEqual(expect.objectContaining({ type: 'KEPT_FILE', name: 'Rules', content: expect.objectContaining({ sourceType: 'PDF', sourceVersion: null, fileName: 'Rules.pdf' }) }));
            expect(keptFiles).toHaveLength(1);
         }
      });

      if (!hasPdf) it('refuses a file that only claims to be a pdf', async () => {
         const before = await everything();
         await importFile(new File(['Hello'], 'Rules.pdf'));
         expect(toast.error).toHaveBeenCalledWith('Notifications.general.importFailed');
         expect(await everything()).toEqual(before);
      });

      if (hasPdf) it('reads a pdf before storing any of it', async () => {
         const before = await everything();
         parsePdfFile.mockRejectedValue(new Error('corrupt'));
         await importFile(new File(['%PDF'], 'Rules.pdf'));
         expect(toast.error).toHaveBeenCalledWith('Notifications.general.importFailed', { id: 'loading' });
         expect(await everything()).toEqual(before);
      });

      it('takes a map file with maps, and keeps it as is without', async () => {
         const before = await everything();
         const content = { rootId: 'm9', name: 'Coast', maps: [{ ...mapRow, id: 'm9', name: 'Coast' }], regions: [], pins: [] };
         await importFile(new File([JSON.stringify({ fileType: 'FULL_MAP', game: 'NEUTRAL', version: app.APP_VERSION, content, mapAssets })], 'coast.cotm'));
         if (hasMaps) {
            expect(toast.success).toHaveBeenCalledWith('Notifications.map.fileImported');
            expect((await app.drawerDatabase.maps.toArray()).map(({ name }) => name).sort()).toEqual(['Atlas', 'Coast']);
            expect((await app.drawerDatabase.items.toArray()).map(({ name }) => name)).toContain('Coast');
            expect(await app.drawerDatabase.mapAssets.count()).toBe(1);
         } else {
            expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.fileKept');
            const { items, mapAssets: images, maps } = await everything();
            expect(items).toContainEqual(expect.objectContaining({ type: 'KEPT_FILE', name: 'coast', content: expect.objectContaining({ sourceType: 'FULL_MAP', sourceVersion: app.APP_VERSION }) }));
            expect({ images, maps }).toEqual({ images: before.mapAssets, maps: before.maps });
         }
      });

      it('keeps a newer file and an unknown one as they are', async () => {
         await importFile(new File([JSON.stringify({ fileType: 'NOTE', game: 'NEUTRAL', version: '99.0.0', content: {} })], 'later.cotm'));
         toast.success.mockClear();
         await importFile(new File([JSON.stringify({ fileType: 'WORLD', game: 'NEUTRAL', version: app.APP_VERSION, content: {} })], 'world.cotm'));
         const kept = await app.drawerDatabase.items.where('type').equals('KEPT_FILE').toArray();
         expect(kept.map(({ name }) => name).sort()).toEqual(['later', 'world']);
      });

      it('stores the map images a drawer file carries', async () => {
         const content = { rootItems: [], folders: [] };
         await importFile(new File([JSON.stringify({ fileType: 'FULL_DRAWER', game: 'NEUTRAL', version: app.APP_VERSION, content, mapAssets })], 'drawer.cotm'));
         expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.importedAsFolder');
         expect(await app.drawerDatabase.mapAssets.toArray()).toEqual([expect.objectContaining({ hash: HASH, mime: 'image/webp', width: 8, height: 8, byteSize: 5 })]);
      });
   });

   it('restores the map rows and images of a full backup', async () => {
      const image = { hash: HASH, mimeType: 'image/webp', width: 8, height: 8, byteSize: 5, createdAt: 1, base64: btoa('image') };
      await app.applyFullBackup({
         fileType: 'FULL_BACKUP', app: 'campaigns-of-the-mist', version: app.APP_VERSION, createdAt: '', localStorage: {},
         indexeddb: { maps: [mapRow], items: [MAP_ITEM], mapAssets: [image] },
      });
      expect(await app.drawerDatabase.maps.toArray()).toEqual([mapRow]);
      expect(await app.drawerDatabase.mapAssets.toArray()).toEqual([expect.objectContaining({ hash: HASH, byteSize: 5 })]);
   });

   describe('exporting from the Drawer', () => {
      it('writes the original file of a stored pdf', async () => {
         await app.drawerDatabase.pdfAssets.put({ hash: HASH, blob: new NodeBlob(['%PDF-1.7']) as Blob, mimeType: 'application/pdf', byteSize: 8, createdAt: 1 });
         await app.exportDrawerItem(PDF_ITEM, t);
         expect(toast.success).toHaveBeenCalledWith('Notifications.pdf.exported');
         expect(downloads.map(({ name }) => name)).toEqual(['Rules.pdf']);
      });

      it('writes a map only with maps', async () => {
         await app.drawerDatabase.mapAssets.put({ hash: HASH, blob: new NodeBlob(['image']) as Blob, mime: 'image/webp', width: 8, height: 8, byteSize: 5, createdAt: 1 });
         const before = await everything();
         await app.exportDrawerItem(MAP_ITEM, t);
         if (hasMaps) expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.itemExported');
         else expect(toast.error).toHaveBeenCalledWith('Notifications.general.exportError');
         expect(downloads).toHaveLength(hasMaps ? 1 : 0);
         expect(await everything()).toEqual(before);
      });

      it('offers the annotations of a pdf only with the reader', () => {
         expect(app.canExportPdfMarkup(PDF_ITEM)).toBe(hasPdf);
         expect(app.canExportPdfMarkup({ ...PDF_ITEM, content: { ...pdf, annotations: {} } })).toBe(false);
         expect(app.drawerItemMenuActions(PDF_ITEM, { canOpenInWindow: false }).includes('EXPORT_ANNOTATIONS')).toBe(hasPdf);
         app.exportDrawerItemMarkup(PDF_ITEM, t);
         expect(downloads.map(({ name }) => name)).toEqual(hasPdf ? ['Rules.cotm'] : []);
         expect(toast.success).toHaveBeenCalledTimes(hasPdf ? 1 : 0);
      });
   });

   describe.each([
      ['the play area', 'main-character-drop-zone'],
      ['the tab strip', 'tab-strip-drop-zone'],
      ['the band around it', null],
   ])('dropping an item on %s', (_label, zone) => {
      const contractIfExpanded = vi.fn();
      const drop = (item: DrawerItem) => {
         const deps = { ...app.useTabManagerStore.getState().actions, contractIfExpanded, tNotifications: t } as never;
         const event = { active: { id: item.id, data: { current: { item } } }, over: null } as never;
         return zone
            ? app.routeDrawerDrag(event, { over: { id: zone }, activeType: 'drawer-item', overType: '', overIdStr: zone } as never, deps)
            : app.routeGenerousTabLane(event, { wasOverTabLane: true, dragKind: 'drawer-openable' } as never, deps);
      };

      it('leaves a file kept as is where it is', async () => {
         await app.drawerDatabase.items.put(KEPT_ITEM);
         const before = await everything();
         drop(KEPT_ITEM);
         await new Promise((resolve) => setTimeout(resolve, 50));
         expect(app.useTabManagerStore.getState()).toMatchObject({ openTabs: [], activeTabId: null });
         expect(await everything()).toEqual(before);
      });

      it.each([['pdf', PDF_ITEM, hasPdf, 'p1'], ['map', MAP_ITEM, hasMaps, 'm1']] as const)('opens a %s only with its feature', async (type, item, present, id) => {
         const before = await everything();
         expect(drop(item)).toBe(true);
         if (present) {
            await waitFor(() => expect(app.useTabManagerStore.getState().activeTabId).toBe(id));
            if (type === 'pdf') expect(await app.drawerDatabase.pdfDocs.get('p1')).toMatchObject({ drawerItemId: 'i-pdf', annotations: { 'ink-1': ink } });
         } else {
            await new Promise((resolve) => setTimeout(resolve, 50));
            expect(app.useTabManagerStore.getState()).toMatchObject({ openTabs: [], activeTabId: null });
            expect(await everything()).toEqual(before);
            expect(toast).toHaveBeenCalledExactlyOnceWith(`Unavailable.itemToast.${type}s`);
         }
         expect(contractIfExpanded).toHaveBeenCalledTimes(present ? 1 : 0);
      });
   });

   describe('the metadata of a link', () => {
      const load = (entity: 'map' | 'pdf' | 'note', id: string, pin?: string) => app.loadLinkMetadata({ kind: 'entity', entity, id, ...(pin && { pin }) });

      it('names a map and a place on it, and never calls it dead without maps', async () => {
         await app.drawerDatabase.mapPins.put({ id: 'poi-1', mapId: 'm1', kind: 'poi', name: 'Gate', x: 0, y: 0, createdAt: 1, updatedAt: 1 } as MapPoi);
         const noMaps = { exists: true, unavailable: 'maps' };
         expect(await load('map', 'm1')).toEqual(hasMaps ? { exists: true, displayName: 'Atlas' } : noMaps);
         expect(await load('map', 'm1', 'poi-1')).toEqual(hasMaps ? { exists: true, displayName: 'Atlas — Gate' } : noMaps);
         expect(await load('map', 'm1', 'gone')).toEqual(hasMaps ? { exists: true, displayName: 'Atlas' } : noMaps);
         expect(await load('map', 'gone')).toEqual(hasMaps ? { exists: false } : noMaps);
      });

      it('names a pdf after its drawer item, and never calls it dead without the reader', async () => {
         const noPdfs = hasPdf ? {} : { unavailable: 'pdfs' };
         expect(await load('pdf', 'p1')).toEqual({ exists: true, displayName: 'Rules', itemType: 'PDF', drawerItemId: 'i-pdf', ...noPdfs });
         expect(await load('pdf', 'gone')).toEqual(hasPdf ? { exists: false } : { exists: true, ...noPdfs });
         expect(await load('note', 'gone')).toEqual({ exists: false });
      });
   });

   it('offers links only to what it can open', async () => {
      const onPick = vi.fn();
      render(<app.LinkTargetList onPick={onPick} />);
      await screen.findByText('Session');
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
      const headings = [...document.querySelectorAll('[cmdk-group-heading]')].map((heading) => heading.textContent?.split('.').at(-1));
      expect(headings).toEqual(['notes', ...(hasPdf ? ['pdfs'] : []), ...(hasMaps ? ['cards', 'maps'] : [])]);

      fireEvent.change(screen.getByPlaceholderText('NoteView.linkPicker.placeholder'), { target: { value: 'atlas' } });
      expect(screen.queryAllByText('Atlas')).toHaveLength(hasMaps ? 2 : 0);
      expect(screen.queryByText('NoteView.linkPicker.empty') !== null).toBe(!hasMaps);
      fireEvent.change(screen.getByPlaceholderText('NoteView.linkPicker.placeholder'), { target: { value: 'rules' } });
      expect(screen.queryByText('NoteView.linkPicker.empty') !== null).toBe(!hasPdf);
   });
});
