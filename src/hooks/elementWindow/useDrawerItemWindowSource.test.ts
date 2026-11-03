// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';

// -- Local Imports --
import { useDrawerItemWindowSource } from './useDrawerItemWindowSource';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import * as repository from '@/lib/drawer/drawerRepository';
import { serializeDrawerContent } from '@/lib/elementWindow/drawerItemSink';

// -- Type Imports --
import type { StatusTracker } from '@/lib/types/character';

/*
 * The row behind a drawer window over the real repository (fake-indexeddb): a deleted row turns the window
 * into a tombstone that keeps the last content and never revives, an edit made elsewhere counts as an
 * external change while the window's own write does not, and a new item id starts over from loading.
 */

const tracker = (name: string): StatusTracker => ({ id: 't1', name, trackerType: 'STATUS', tiers: [false, false, false, false, false, false] });

let lastWritten: string | null;
const sink = { idle: async () => {}, version: () => 0, lastWritten: () => lastWritten };

async function createRow(name: string): Promise<string> {
   const record = await repository.createItem({ name, game: 'NEUTRAL', type: 'STATUS_TRACKER', content: tracker(name), parentFolderId: null });
   return record.id;
}

beforeEach(async () => {
   await drawerDatabase.folders.clear();
   await drawerDatabase.items.clear();
   lastWritten = null;
});

afterEach(cleanup);

describe('useDrawerItemWindowSource', () => {
   it('turns a deleted row into a tombstone that keeps the last content and stays one', async () => {
      const itemId = await createRow('bleeding');
      const { result } = renderHook(() => useDrawerItemWindowSource(itemId, sink));
      await waitFor(() => expect(result.current.status).toBe('live'));
      const row = await repository.getItem(itemId);

      await repository.deleteItem(itemId);
      await waitFor(() => expect(result.current.status).toBe('tombstoned'));
      expect((result.current.item?.content as StatusTracker).name).toBe('bleeding');
      expect(await repository.getItem(itemId)).toBeUndefined();

      // A row brought back later (an undo elsewhere) does not revive the window.
      await drawerDatabase.items.put(row!);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(result.current.status).toBe('tombstoned');
   });

   it('counts an edit made elsewhere, but not the window\'s own write', async () => {
      const itemId = await createRow('bleeding');
      const { result } = renderHook(() => useDrawerItemWindowSource(itemId, sink));
      await waitFor(() => expect(result.current.status).toBe('live'));
      expect(result.current.externalChange).toBe(0);

      const own = tracker('poisoned');
      lastWritten = serializeDrawerContent(own);
      await repository.updateItemContent(itemId, own);
      await waitFor(() => expect((result.current.item?.content as StatusTracker).name).toBe('poisoned'));
      expect(result.current.externalChange).toBe(0);

      await repository.updateItemContent(itemId, tracker('burning'));
      await waitFor(() => expect((result.current.item?.content as StatusTracker).name).toBe('burning'));
      expect(result.current.externalChange).toBe(1);
   });

   it('starts over from loading on a new item id, keeping the last row meanwhile', async () => {
      const first = await createRow('bleeding');
      const second = await createRow('poisoned');
      const { result, rerender } = renderHook(({ id }) => useDrawerItemWindowSource(id, sink), { initialProps: { id: first } });
      await waitFor(() => expect(result.current.status).toBe('live'));

      rerender({ id: second });
      expect(result.current.status).toBe('loading');
      expect(result.current.item?.id).toBe(first);
      await waitFor(() => expect(result.current.item?.id).toBe(second));
      expect(result.current.status).toBe('live');
      expect(result.current.externalChange).toBe(0);
   });
});
