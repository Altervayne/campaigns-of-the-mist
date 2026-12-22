// -- Library Imports --
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { getCharacter } from '@/lib/character/characterRepository';
import { peekInstance } from '@/lib/character/characterStoreRegistry';
import { __resetMobileKeepAliveForTest, __setMobileResidentBudgetForTest, useTabManagerStore } from '@/lib/character/tabManagerStore';
import { characterKind } from './characterKind';

// -- Type Imports --
import type { Character } from '@/lib/types/character';

/* An edit made just before a phone drops the character to stay within its budget. */

const makeCharacter = (id: string): Character => ({
   id, name: id, game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] },
});
const actions = () => useTabManagerStore.getState().actions;

beforeEach(async () => {
   const store = new Map<string, string>();
   (globalThis as unknown as { localStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }).localStorage = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => void store.set(key, value),
      removeItem: (key) => void store.delete(key),
   };
   await drawerDatabase.characters.clear();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   __resetMobileKeepAliveForTest();
   __setMobileResidentBudgetForTest(2);
});

afterEach(async () => {
   for (const id of characterKind.instanceIds()) await characterKind.discard(id);
   __resetMobileKeepAliveForTest();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});

it('is stored and comes back with the tab', async () => {
   actions().mobileOpenCharacter(makeCharacter('A'));
   actions().mobileOpenCharacter(makeCharacter('B'));
   peekInstance('A')!.getState().actions.updateCharacterName('Edited');
   actions().mobileOpenCharacter(makeCharacter('C'));

   expect(peekInstance('A')).toBeUndefined();
   expect(useTabManagerStore.getState().openTabs.find((tab) => tab.id === 'A')?.title).toBe('Edited');
   await vi.waitFor(async () => expect((await getCharacter('A'))?.name).toBe('Edited'));

   await actions().mobileSetActiveTab('A');
   expect(peekInstance('A')?.getState().character?.name).toBe('Edited');
});
