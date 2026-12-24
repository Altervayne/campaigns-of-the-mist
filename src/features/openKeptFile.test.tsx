// @vitest-environment jsdom

// -- Testing Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';

// -- Local Imports --
import { bytesOf, envelope, installRealBlobs } from '@/lib/keptFiles/keptFileFixtures';

// -- Type Imports --
import type { ChangeEvent } from 'react';

/* A map and a pdf kept by a build that has no use for them, then opened by the full one over the same storage. */

const { toast } = vi.hoisted(() => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(() => 'loading'), dismiss: vi.fn() }),
}));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string) => key }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('@/lib/pdf/parsePdf', () => ({ parsePdfFile: async () => ({ pageCount: 4, title: 'Rules', coverBlob: null }) }));

const LISTS = { full: () => import('./full'), web: () => import('./web'), core: () => import('./core') };

/** Loads a fresh copy of the app over the list of `build`. The stored data stays. */
async function loadApp(build: keyof typeof LISTS) {
   vi.resetModules();
   // The tests resolve `@features` to the full list, so a mock of it also stands in for that list.
   vi.doUnmock('@features');
   const { FEATURES } = await LISTS[build]();
   vi.doMock('@features', () => ({ FEATURES }));
   return {
      ...(await import('@/components/molecules/drawer/DrawerItemNote')),
      ...(await import('@/hooks/drawer/useDrawerFileImport')),
      ...(await import('@/lib/drawer/drawerDatabase')),
      ...(await import('@/lib/keptFiles/openKeptFile')),
   };
}
type App = Awaited<ReturnType<typeof loadApp>>;

const t = ((key: string) => key) as never;
const HASH = 'a'.repeat(64);
const node = (id: string, parentMapId: string | null) => ({ id, name: id, parentMapId, order: 0, imageAssetHash: null, dims: null, viewport: null, createdAt: 1, updatedAt: 1 });
const ATLAS = () => envelope({
   fileType: 'FULL_MAP',
   content: { rootId: 'm1', name: 'Atlas', maps: [node('m1', null), node('m2', 'm1')], regions: [], pins: [{ id: 'p1', mapId: 'm2', kind: 'poi', name: 'Gate', x: 0, y: 0, createdAt: 1, updatedAt: 1 }] },
   mapAssets: { [HASH]: { mimeType: 'image/webp', width: 8, height: 8, base64: btoa('image') } },
   tags: {
      definitions: { a: { name: 'Coast', icon: 'tag', imageAssetHash: null, description: '', color: null, display: 'full' } },
      assignments: [{ entityType: 'mapLocation', entityId: 'p1', tagId: 'a' }, { entityType: 'drawerItem', entityId: 'old', tagId: 'a' }],
   },
}, 'My atlas.cotm');
const RULES = () => new File(['%PDF-1.7 rules'], 'Rules.pdf');

describe.each([
   { build: 'web', file: ATLAS, type: 'MAP', reason: 'maps' },
   { build: 'core', file: RULES, type: 'PDF', reason: 'pdfs' },
] as const)('a $type kept by the $build build', ({ build, file, type, reason }) => {
   let before: App;
   let full: App;

   const keep = async () => {
      const { result } = renderHook(() => before.useDrawerFileImport(null));
      await act(() => result.current.handleFileSelected({ target: { files: [file()] } } as unknown as ChangeEvent<HTMLInputElement>));
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.fileKept'), { timeout: 4000 });
      return (await full.drawerDatabase.items.toArray())[0];
   };
   const countRows = async () => Object.fromEntries(await Promise.all(full.drawerDatabase.tables.map(async (table) => [table.name, await table.count()] as const)));

   beforeAll(async () => {
      installRealBlobs();
      before = await loadApp(build);
      full = await loadApp('full');
   }, 120_000);
   afterAll(() => {
      vi.doUnmock('@features');
      vi.unstubAllGlobals();
   });
   beforeEach(async () => {
      vi.clearAllMocks();
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      await Promise.all(full.drawerDatabase.tables.map((table) => table.clear()));
   });
   afterEach(() => {
      cleanup();
      vi.restoreAllMocks();
   });

   it('stays a kept file there, and becomes the real item in the full build', async () => {
      const kept = await keep();
      await before.openKeptFile(kept.id, t);
      expect(toast).toHaveBeenLastCalledWith(`Unavailable.keptFileToast.${reason}`);
      expect(await full.drawerDatabase.items.toArray()).toEqual([kept]);

      toast.success.mockClear();
      await full.openKeptFile(kept.id, t);
      expect(toast.success).toHaveBeenCalledExactlyOnceWith('Notifications.drawer.keptFileOpened', { id: 'loading' });
      const [item, ...others] = await full.drawerDatabase.items.toArray();
      expect(others).toEqual([]);
      expect(item).toMatchObject({ id: kept.id, name: kept.name, type, parentFolderId: 'root', order: 0 });
      expect(await full.drawerDatabase.keptFiles.count()).toBe(1);

      if (type === 'MAP') {
         const { rootMapId } = item.content as { rootMapId: string };
         const maps = await full.drawerDatabase.maps.toArray();
         expect(maps.map(({ id, parentMapId }) => (parentMapId ? parentMapId : id))).toEqual([rootMapId, rootMapId]);
         const [pin] = await full.drawerDatabase.mapPins.toArray();
         expect((await full.drawerDatabase.tagAssignments.toArray()).map(({ entityId }) => entityId).sort()).toEqual([kept.id, pin.id].sort());
         expect(await full.drawerDatabase.mapAssets.count()).toBe(1);
      } else {
         const { assetHash } = item.content as { assetHash: string };
         expect(await bytesOf((await full.drawerDatabase.pdfAssets.get(assetHash))!.blob)).toEqual(await bytesOf(RULES()));
      }
   });

   it('stays as it is when its bytes cannot be stored', async () => {
      const kept = await keep();
      const rows = await countRows();
      const table = type === 'MAP' ? full.drawerDatabase.mapAssets : full.drawerDatabase.pdfAssets;
      const fail = () => { throw new Error('disk full'); };
      table.hook('creating', fail);
      await full.openKeptFile(kept.id, t);
      table.hook('creating').unsubscribe(fail);
      expect(toast.error).toHaveBeenCalledExactlyOnceWith('Notifications.drawer.keptFileOpenFailed', { id: 'loading' });
      expect(await full.drawerDatabase.items.toArray()).toEqual([kept]);
      expect(await countRows()).toEqual(rows);
   });

   it('says in each build whether it may be opened', async () => {
      const { id } = await keep();
      render(<before.DrawerItemNote itemId={id} type="KEPT_FILE" />);
      expect(await screen.findByText(`Unavailable.${reason}`)).toBeTruthy();
      cleanup();
      render(<full.DrawerItemNote itemId={id} type="KEPT_FILE" />);
      expect(await screen.findByText('Drawer.Types.keptMayOpen')).toBeTruthy();
   });
});
