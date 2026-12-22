// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { importNote } from '@/lib/notes/noteRepository';
import { disposeNoteInstance, getNoteInstanceIds } from '@/lib/notes/noteStoreRegistry';
import { seedDemo, teardownDemo } from '@/lib/tutorial/demo/demoContentHandler';
import * as deviceTypeModule from '@/hooks/useDeviceType';
import { getCharacterInstanceIds } from './characterStoreRegistry';
import { __resetMobileKeepAliveForTest, runCharacterBoot, useTabManagerStore } from './tabManagerStore';
import { WORKSPACE_KEY, clearWorkspace, readWorkspace, writeWorkspace } from './workspaceSession';

/* Tabs of a type this version does not know: stored by a newer one, kept in the session, never shown or loaded. */

const FIRST = { id: 'x1', type: 'container', layout: { columns: 2 } };
const SECOND = { id: 'x2', type: 'container' };
const note = (id: string) => ({ id, type: 'note' as const });

const manager = () => useTabManagerStore.getState();
const store = (openTabs: unknown[], activeId: string | null) => localStorage.setItem(WORKSPACE_KEY, JSON.stringify({ openTabs, activeId }));
const stored = () => JSON.parse(localStorage.getItem(WORKSPACE_KEY)!) as { openTabs: { id: string }[]; activeId: string | null };
const storedIds = () => stored().openTabs.map((tab) => tab.id);
const shownIds = () => manager().openTabs.map((tab) => tab.id);

const onDevice = (type: 'mobile' | 'desktop') => vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue(type);

beforeEach(async () => {
   const items = new Map<string, string>();
   (globalThis as unknown as { localStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }).localStorage = {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, value),
      removeItem: (key) => void items.delete(key),
   };
   __resetMobileKeepAliveForTest();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   await Promise.all([drawerDatabase.notes.clear(), drawerDatabase.characters.clear(), drawerDatabase.items.clear()]);
   for (const id of ['a', 'b', 'c']) await importNote({ id, title: id, body: '' }, null);
});

afterEach(() => {
   vi.restoreAllMocks();
   getNoteInstanceIds().forEach(disposeNoteInstance);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});

describe.each(['desktop', 'mobile'] as const)('booting on %s', (device) => {
   beforeEach(() => { onDevice(device); });

   it('keeps them as stored, in place, and shows none', async () => {
      store([FIRST, note('a'), SECOND, note('b')], 'b');
      await runCharacterBoot();
      expect(shownIds()).toEqual(['a', 'b']);
      expect(manager().activeTabId).toBe('b');
      expect(getCharacterInstanceIds()).toEqual([]);
      expect(storedIds()).toEqual(['x1', 'a', 'x2', 'b']);
      expect(stored().openTabs[0]).toEqual(FIRST);
   });

   it('lands on the first tab when one was active', async () => {
      store([FIRST, note('a'), note('b')], 'x1');
      await runCharacterBoot();
      expect(manager().activeTabId).toBe('a');
      expect(stored()).toMatchObject({ activeId: 'a', openTabs: [FIRST, { id: 'a' }, { id: 'b' }] });
   });

   it('lands on the menu when there is nothing else, and keeps them', async () => {
      store([FIRST, SECOND], 'x2');
      await runCharacterBoot();
      expect(shownIds()).toEqual([]);
      expect(manager().activeTabId).toBeNull();
      expect(stored().openTabs).toEqual([FIRST, SECOND]);
   });
});

describe('using the app', () => {
   it('keeps them through open, switch, reorder, zoom and close on a desktop', async () => {
      onDevice('desktop');
      store([note('a'), FIRST, note('b'), SECOND], 'a');
      await runCharacterBoot();
      const { actions } = manager();

      await actions.openNoteTab('c');
      expect(storedIds()).toEqual(['a', 'x1', 'b', 'x2', 'c']);
      actions.setActiveTab('b');
      actions.setTabZoom('b', 1.5);
      actions.reorderTabs('b', 'a');
      expect(storedIds()).toEqual(['b', 'x2', 'a', 'x1', 'c']);
      actions.closeTab('a');
      expect(storedIds()).toEqual(['b', 'x2', 'x1', 'c']);
      actions.closeTab('b');
      actions.closeTab('c');
      actions.deactivate();
      expect(stored()).toEqual({ openTabs: [SECOND, FIRST], activeId: null });
      expect(shownIds()).toEqual([]);
   });

   it('keeps them through open, switch and close on a phone', async () => {
      onDevice('mobile');
      store([note('a'), FIRST, note('b')], 'a');
      await runCharacterBoot();
      const { actions } = manager();
      await actions.mobileOpenNoteTab('c');
      await actions.mobileSetActiveTab('b');
      await actions.refreshMobileDirtyFlags();
      expect(storedIds()).toEqual(['a', 'x1', 'b', 'c']);
      await actions.mobileCloseTab('a');
      expect(storedIds()).toEqual(['x1', 'b', 'c']);
   });

   it('keeps them through a tutorial that writes the session', async () => {
      onDevice('desktop');
      store([note('a'), FIRST], 'a');
      await runCharacterBoot();
      const before = localStorage.getItem(WORKSPACE_KEY);
      const handle = await seedDemo('character');
      manager().actions.deactivate();
      expect(storedIds()).toContain('x1');
      await teardownDemo(handle);
      expect(localStorage.getItem(WORKSPACE_KEY)).toBe(before);
   });
});

describe('the stored session', () => {
   it('keeps one whose id is also an open tab, once', () => {
      store([note('a'), { id: 'a', type: 'container' }], 'a');
      writeWorkspace(readWorkspace());
      writeWorkspace(readWorkspace());
      expect(readWorkspace()).toEqual({ openTabs: [note('a')], activeId: 'a' });
      expect(stored().openTabs).toEqual([note('a'), { id: 'a', type: 'container' }]);
   });

   it('does not multiply them when a tab is stored twice', () => {
      store([note('a'), FIRST, note('a')], 'a');
      writeWorkspace(readWorkspace());
      writeWorkspace(readWorkspace());
      expect(storedIds()).toEqual(['a', 'x1', 'a']);
   });

   it('reads an entry without a type as a character', () => {
      store([{ id: 'old' }, FIRST], 'old');
      expect(readWorkspace()).toEqual({ openTabs: [{ id: 'old', type: 'character' }], activeId: 'old' });
   });

   it('drops them on a reset', () => {
      store([FIRST, note('a')], 'a');
      clearWorkspace();
      writeWorkspace({ openTabs: [note('b')], activeId: 'b' });
      expect(storedIds()).toEqual(['b']);
   });
});
