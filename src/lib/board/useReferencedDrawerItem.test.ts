// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { saveBoardItemToLinkedDrawerItem } from './boardItemSaveBack';
import { resolveReferencedDrawerItem, useReferencedDrawerItem } from './useReferencedDrawerItem';

// -- Type Imports --
import type { DrawerItemContent } from '@/lib/types/drawer';
import type { StatusTracker } from '@/lib/types/character';

/*
 * Tests for the reference resolver (the read behind the live mirror), against
 * fake-indexeddb: a source edit is reflected, a deleted source dangles. The hook test
 * covers the live re-read on a write that bypasses the drawer commands.
 */

function seedDrawerItem(id: string, content: DrawerItemContent) {
   return drawerDatabase.items.add({ id, name: id, parentFolderId: 'root', order: 0, game: 'LEGENDS', type: 'STATUS_TRACKER', createdAt: 0, updatedAt: 0, content });
}

beforeEach(async () => {
   await drawerDatabase.items.clear();
});
afterEach(cleanup);

describe('resolveReferencedDrawerItem', () => {
   it('returns the live content of an existing source', async () => {
      await seedDrawerItem('src-1', { trackerType: 'STATUS', name: 'Wounded' } as unknown as DrawerItemContent);

      const result = await resolveReferencedDrawerItem('src-1');

      expect(result.status).toBe('live');
      expect(result.content).toMatchObject({ name: 'Wounded' });
   });

   it('reflects an updated source on re-read (simulating a drawer change)', async () => {
      await seedDrawerItem('src-1', { trackerType: 'STATUS', name: 'Wounded' } as unknown as DrawerItemContent);
      expect((await resolveReferencedDrawerItem('src-1')).content).toMatchObject({ name: 'Wounded' });

      // A drawer edit updates the item; the next read (what the engine subscription triggers) sees it.
      await drawerDatabase.items.update('src-1', { content: { trackerType: 'STATUS', name: 'Healed' } as unknown as DrawerItemContent });

      expect((await resolveReferencedDrawerItem('src-1')).content).toMatchObject({ name: 'Healed' });
   });

   it('dangles when the source has been deleted', async () => {
      await seedDrawerItem('src-1', { trackerType: 'STATUS', name: 'Wounded' } as unknown as DrawerItemContent);
      await drawerDatabase.items.delete('src-1');

      const result = await resolveReferencedDrawerItem('src-1');

      expect(result.status).toBe('dangling');
      expect(result.content).toBeNull();
   });
});

describe('useReferencedDrawerItem', () => {
   it('re-reads the source after a board save-back writes it directly', async () => {
      const tracker: StatusTracker = { id: 'trk-1', name: 'Wounded', trackerType: 'STATUS', tiers: [true, false, false] };
      await seedDrawerItem('src-1', tracker as unknown as DrawerItemContent);

      const { result } = renderHook(() => useReferencedDrawerItem('src-1'));
      await waitFor(() => expect(result.current.content).toMatchObject({ name: 'Wounded' }));

      const saved = await saveBoardItemToLinkedDrawerItem('src-1', { ...tracker, name: 'Healed' });

      expect(saved.linkedItemUpdated).toBe(true);
      await waitFor(() => expect(result.current.content).toMatchObject({ name: 'Healed' }));
   });
});
