// -- Library Imports --
import { expect, it, vi } from 'vitest';

const { revealDrawerItem, addItem } = vi.hoisted(() => ({ revealDrawerItem: vi.fn(), addItem: vi.fn() }));
vi.mock('@/lib/portals/revealDrawerItem', () => ({ revealDrawerItem }));
vi.mock('@/lib/drawer/drawerRepository', () => ({ getItem: async () => ({ id: 'k', name: 'World', type: 'KEPT_FILE', content: { payloadHash: 'h' } }), getAllFolders: async () => [] }));
vi.mock('./boardStoreRegistry', () => ({ getActiveBoardStore: () => ({ getState: () => ({ items: { origin: { id: 'origin' } }, actions: { addItem } }) }) }));

// -- Local Imports --
import { spawnDrawerItemBeside } from './spawnBesideItem';

it('shows a file kept as is in the Drawer rather than calling it gone', async () => {
   const onMissing = vi.fn();
   await spawnDrawerItemBeside('k', 'origin', onMissing);
   expect(revealDrawerItem).toHaveBeenCalledWith('k', { onMissing });
   expect(addItem).not.toHaveBeenCalled();
   expect(onMissing).not.toHaveBeenCalled();
});
