// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { getNote, importNote } from '@/lib/notes/noteRepository';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { openEntityTab } from './openEntityTab';

// -- Type Imports --
import type { OpenEntityDeps } from './openEntityTab';

/* Following a link to a note: focus an open tab, reopen a closed note, report a dead one. */

const makeDeps = () => {
   const calls: string[] = [];
   const deps = {
      actions: {
         setActiveTab: vi.fn(() => { calls.push('focus'); }),
         openNoteTab: vi.fn(async () => { calls.push('open'); }),
      } as unknown as OpenEntityDeps['actions'],
      onMissing: vi.fn(),
      onNavigated: vi.fn(() => { calls.push('navigated'); }),
   };
   return { calls, deps };
};

beforeEach(async () => {
   await Promise.all([drawerDatabase.notes.clear(), drawerDatabase.items.clear()]);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});

afterEach(() => useTabManagerStore.setState({ openTabs: [], activeTabId: null }));

describe('a link to a note', () => {
   it('focuses an open tab and leaves its row alone', async () => {
      await importNote({ id: 'n1', title: 'T', body: 'B' }, null);
      const before = await getNote('n1');
      useTabManagerStore.setState({ openTabs: [{ id: 'n1', type: 'note' }], activeTabId: null });

      const { calls, deps } = makeDeps();
      await openEntityTab('note', 'n1', deps);
      expect(calls).toEqual(['focus', 'navigated']);
      expect(await getNote('n1')).toEqual(before);
   });

   it('records the jump, then opens a closed note', async () => {
      await importNote({ id: 'n1', title: 'T', body: 'B' }, 'item-1');
      const { calls, deps } = makeDeps();
      await openEntityTab('note', 'n1', deps);
      await vi.waitFor(() => expect(calls).toEqual(['navigated', 'open']));
      expect(await getNote('n1')).toMatchObject({ body: 'B', drawerItemId: 'item-1' });
   });

   it('reports a note that no longer exists', async () => {
      const { calls, deps } = makeDeps();
      await openEntityTab('note', 'gone', deps);
      expect(deps.onMissing).toHaveBeenCalledOnce();
      expect(calls).toEqual([]);
   });
});
