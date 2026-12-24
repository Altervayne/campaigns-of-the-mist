// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

const { toast } = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// -- Local Imports --
import { useSaveMapToDrawer } from './useSaveMapToDrawer';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createFolder } from '@/lib/drawer/drawerRepository';
import { listRootMaps, putMapNode } from '@/lib/maps/mapRepository';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useMapStore } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapNode } from '@/lib/types/map';

/* Saving a map files a reference to its rows, and saving it under a new identity copies them. */

const atlas: MapNode = { id: 'm1', parentMapId: null, name: 'Atlas', imageAssetHash: null, dims: null, viewport: null, order: 1, createdAt: 1, updatedAt: 1 };
const filed = async () => (await drawerDatabase.items.toArray()).map(({ name, type, parentFolderId, content }) => ({ name, type, parentFolderId, content }));

let folderId: string;
const run = async (save: 'saveMapToDrawer' | 'saveMapAsToDrawer') => {
   const { result } = renderHook(() => useSaveMapToDrawer());
   await act(() => result.current[save]());
};

beforeEach(async () => {
   vi.clearAllMocks();
   await Promise.all([drawerDatabase.maps, drawerDatabase.items, drawerDatabase.folders].map((table) => table.clear()));
   folderId = (await createFolder({ name: 'Places', parentFolderId: null })).id;
   await putMapNode(atlas);
   useDrawerStore.setState({ currentFolderId: folderId });
   useTabManagerStore.setState({ openTabs: [{ id: 'm1', type: 'map' }], activeTabId: 'm1' });
   useMapStore.setState({ activeMapId: 'm1' });
});
afterEach(() => {
   cleanup();
   useDrawerStore.setState({ currentFolderId: null });
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   useMapStore.getState().actions.point(null);
});

it('files a new map in the open folder, then only refreshes that item', async () => {
   await run('saveMapToDrawer');
   expect(await filed()).toEqual([{ name: 'Atlas', type: 'MAP', parentFolderId: folderId, content: { rootMapId: 'm1' } }]);
   expect(toast.success).toHaveBeenCalledWith('Notifications.map.saved [Places]');

   await putMapNode({ ...atlas, name: 'Old Atlas' });
   await run('saveMapToDrawer');
   expect(await filed()).toEqual([{ name: 'Old Atlas', type: 'MAP', parentFolderId: folderId, content: { rootMapId: 'm1' } }]);
   expect(toast.error).not.toHaveBeenCalled();
});

it('copies a map into the open folder and opens the copy', async () => {
   await run('saveMapAsToDrawer');

   const roots = await listRootMaps();
   expect(roots.map(({ name }) => name)).toEqual(['Atlas', 'Atlas (copy)']);
   expect(roots[0]).toEqual(atlas);
   expect(await filed()).toEqual([{ name: 'Atlas (copy)', type: 'MAP', parentFolderId: folderId, content: { rootMapId: roots[1].id } }]);
   expect(useTabManagerStore.getState().activeTabId).toBe(roots[1].id);
   expect(toast.success).toHaveBeenCalledWith('Notifications.map.duplicated');
});

it('reports a map that cannot be copied', async () => {
   await drawerDatabase.maps.clear();
   await run('saveMapAsToDrawer');
   expect(toast.error).toHaveBeenCalledWith('Notifications.drawer.actionFailed');
   expect(await filed()).toEqual([]);
});

it('does nothing without an open map', async () => {
   useMapStore.setState({ activeMapId: null });
   await run('saveMapToDrawer');
   await run('saveMapAsToDrawer');
   expect(await filed()).toEqual([]);
   expect(toast.success).not.toHaveBeenCalled();
});
