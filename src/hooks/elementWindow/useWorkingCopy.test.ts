// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// -- Local Imports --
import { useWorkingCopy } from './useWorkingCopy';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import * as repository from '@/lib/drawer/drawerRepository';
import { drawerCommandEngine } from '@/lib/drawer/drawerCommandEngine';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Type Imports --
import type { StatusTracker } from '@/lib/types/character';

/*
 * Make a working copy over the real repository and drawer store (fake-indexeddb): the window re-binds only
 * when the row created under its preset id appears, a cancelled naming leaves it bound to its source, and a
 * closed window stops listening.
 */

const tracker = (): StatusTracker => ({ id: 't1', name: 'bleeding', trackerType: 'STATUS', tiers: [false, false, false, false, false, false] });

let sourceId: string;
let folderId: string;
const keys = () => useElementWindowStore.getState().windows.map((entry) => entry.key);

/** Confirms the pending naming window the way the drawer does: create the item, then clear the pending drop. */
async function confirmNaming(name: string): Promise<string> {
   const pending = useDrawerStore.getState().pendingItem!;
   const { actions } = useDrawerStore.getState();
   await actions.addItem(name, pending.game, pending.type, pending.content, pending.parentFolderId, pending.presetId);
   actions.clearPendingItemDrop();
   return pending.presetId!;
}

async function requestCopy(copy: ReturnType<typeof useWorkingCopy>) {
   copy({ content: tracker(), parentFolderId: folderId });
   await waitFor(() => expect(useDrawerStore.getState().pendingItem).not.toBeNull());
}

beforeEach(async () => {
   await drawerDatabase.folders.clear();
   await drawerDatabase.items.clear();
   drawerCommandEngine.clear();
   useDrawerStore.setState({ pendingItem: null });
   useElementWindowStore.getState().actions.closeAll();
   folderId = (await repository.createFolder({ name: 'Statuses', parentFolderId: null })).id;
   sourceId = (await repository.createItem({ name: 'Bleeding', game: 'NEUTRAL', type: 'STATUS_TRACKER', content: tracker(), parentFolderId: folderId })).id;
   useElementWindowStore.getState().actions.open({ kind: 'drawerItem', itemId: sourceId }, { label: 'Bleeding' });
});

afterEach(() => {
   cleanup();
   useElementWindowStore.getState().actions.closeAll();
});

describe('useWorkingCopy', () => {
   it('re-binds the window to the created copy, in the source folder', async () => {
      const onBound = vi.fn();
      const { result } = renderHook(() => useWorkingCopy(`drawerItem:${sourceId}`, onBound));
      await requestCopy(result.current);
      expect(useDrawerStore.getState().pendingItem?.parentFolderId).toBe(folderId);

      // An unrelated row appearing first changes nothing.
      await repository.createItem({ name: 'Other', game: 'NEUTRAL', type: 'STATUS_TRACKER', content: tracker(), parentFolderId: null });
      expect(keys()).toEqual([`drawerItem:${sourceId}`]);

      const copyId = await confirmNaming('Bleeding (copy)');
      await waitFor(() => expect(keys()).toEqual([`drawerItem:${copyId}`]));
      expect(onBound).toHaveBeenCalledTimes(1);
      expect((await repository.getItem(copyId))?.parentFolderId).toBe(folderId);
   });

   it('stays bound to its source when the naming is cancelled', async () => {
      const onBound = vi.fn();
      const { result } = renderHook(() => useWorkingCopy(`drawerItem:${sourceId}`, onBound));
      await requestCopy(result.current);
      useDrawerStore.getState().actions.clearPendingItemDrop();

      await repository.createItem({ name: 'Other', game: 'NEUTRAL', type: 'STATUS_TRACKER', content: tracker(), parentFolderId: null });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(keys()).toEqual([`drawerItem:${sourceId}`]);
      expect(onBound).not.toHaveBeenCalled();
   });

   it('stops listening once the window is gone', async () => {
      const onBound = vi.fn();
      const { result, unmount } = renderHook(() => useWorkingCopy(`drawerItem:${sourceId}`, onBound));
      await requestCopy(result.current);
      unmount();

      await confirmNaming('Bleeding (copy)');
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(keys()).toEqual([`drawerItem:${sourceId}`]);
      expect(onBound).not.toHaveBeenCalled();
   });
});
