// @vitest-environment jsdom

// -- Library Imports --
import { useCallback } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';

/*
 * The character tab's close flow over the real tab manager, character registry and persistence handle
 * (fake-indexeddb). A stand-in window body holds a debounced edit and flushes it into the owner on unmount,
 * as every real body does. Closing the tab must unmount the owner's windows before the dirty check, so the
 * pending edit counts; the dialog then settles the tab, and one toast reports the closed windows.
 */

const mocks = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/elementWindow/elementWindowGate', () => ({ canHostElementWindowsNow: () => true }));
vi.mock('@/lib/elementWindow/elementWindowToasts', () => ({
   notifyOwnerWindowsClosed: mocks.notify,
   notifyWindowCapClosed: vi.fn(),
}));

import { CharacterTab } from '@/components/organisms/tabs/CharacterTab';
import { useInputDebouncer } from '@/hooks/useInputDebouncer';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { disposeInstance, getCharacterInstanceIds, peekInstance } from '@/lib/character/characterStoreRegistry';
import { detachPersistenceHandle } from '@/lib/character/characterPersistence';
import { getCharacter } from '@/lib/character/characterRepository';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { takeClosedWindows } from '@/lib/elementWindow/ownerWindowClose';
import { ownerIdOf } from '@/lib/elementWindow/elementAddress';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Type Imports --
import type { Character } from '@/lib/types/character';

const character = (id: string, name: string): Character =>
   ({ id, name, game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] } }) as unknown as Character;

const cardWindow = (characterId: string, cardId: string) => ({ kind: 'characterCard', characterId, cardId }) as const;
const keys = () => useElementWindowStore.getState().windows.map((entry) => entry.key);

/** Each flush records whether the owner was still registered when it landed. */
let flushes: { value: string; ownerAlive: boolean }[] = [];

/** A window body bound to its owner's name through a debounced buffer that flushes on unmount. */
function StandInBody({ windowKey, characterId }: { windowKey: string; characterId: string }) {
   const name = peekInstance(characterId)?.getState().character?.name ?? '';
   const commit = useCallback((value: string) => {
      const owner = peekInstance(characterId);
      flushes.push({ value, ownerAlive: owner !== undefined });
      owner?.getState().actions.updateCharacterName(value);
   }, [characterId]);
   const [value, setValue] = useInputDebouncer(name, commit);
   return <input aria-label={windowKey} value={value} onChange={(event) => setValue(event.target.value)} />;
}

function StandInHost() {
   const windows = useElementWindowStore((state) => state.windows);
   return windows.map((entry) => {
      const owner = ownerIdOf(entry.address);
      return owner ? <StandInBody key={entry.key} windowKey={entry.key} characterId={owner} /> : <div key={entry.key} />;
   });
}

function TabStrip() {
   const tabs = useTabManagerStore((state) => state.openTabs);
   return tabs.map((tab) => <CharacterTab key={tab.id} tab={tab} isActive={false} />);
}

function renderWorkspace() {
   return render(
      <DndContext>
         <StandInHost />
         <TabStrip />
      </DndContext>,
   );
}

function openWindow(characterId: string, cardId: string) {
   act(() => {
      useElementWindowStore.getState().actions.open(cardWindow(characterId, cardId), { label: cardId });
   });
}

function typeInWindow(characterId: string, cardId: string, value: string) {
   fireEvent.change(screen.getByLabelText(`characterCard:${characterId}:${cardId}`), { target: { value } });
}

const isOpen = (id: string) => useTabManagerStore.getState().openTabs.some((tab) => tab.id === id);

/** Closes through `request` and waits for the check to settle: the tab closes or its warning opens. */
async function closeAndSettle(request: () => void): Promise<void> {
   request();
   await waitFor(() => expect(!isOpen('A') || screen.queryByRole('alertdialog') !== null).toBe(true));
}
const clickClose = () => closeAndSettle(() => fireEvent.click(screen.getByLabelText('Tabs.closeTab')));
const closeFromPalette = () => closeAndSettle(() => act(() => useTabManagerStore.getState().actions.closeActiveTab()));

beforeEach(async () => {
   flushes = [];
   mocks.notify.mockClear();
   await drawerDatabase.characters.clear();
   await drawerDatabase.items.clear();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null, pendingCloseTabId: null });
   useElementWindowStore.setState({ windows: [], activeKey: null, flashNonces: {}, undoTargets: {} });
   // Opened from the drawer, so it starts clean.
   await drawerDatabase.items.put({
      id: 'drawer-a', parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'LEGENDS', type: 'FULL_CHARACTER_SHEET', name: 'Kael',
      createdAt: 0, updatedAt: 0, content: character('A', 'Kael'),
   });
   useTabManagerStore.getState().actions.openCharacterTab(character('A', 'Kael'), 'drawer-a');
});

afterEach(async () => {
   cleanup();
   takeClosedWindows('A');
   getCharacterInstanceIds().forEach((id) => {
      detachPersistenceHandle(id);
      disposeInstance(id);
   });
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   await new Promise((resolve) => setTimeout(resolve, 0));
});

describe('CharacterTab close with element windows', () => {
   it('flushes a pending window edit before the dirty check, so a clean character asks first', async () => {
      renderWorkspace();
      act(() => {
         useElementWindowStore.getState().actions.open({ kind: 'drawerItem', itemId: 'd1' }, { label: 'Drawer item' });
      });
      openWindow('A', 'c1');
      typeInWindow('A', 'c1', 'Kael the Bold');
      expect(peekInstance('A')!.getState().hasUnsavedChanges).toBe(false);

      await clickClose();

      const owner = peekInstance('A')!.getState();
      expect(owner.character?.name).toBe('Kael the Bold');
      expect(owner.hasUnsavedChanges).toBe(true);
      expect(screen.getByRole('alertdialog')).toBeTruthy();
      expect(isOpen('A')).toBe(true);
      expect(keys()).toEqual(['drawerItem:d1']);
      expect(mocks.notify).not.toHaveBeenCalled();
   });

   it('confirm disposes the owner after its windows flushed, with a plain toast', async () => {
      renderWorkspace();
      openWindow('A', 'c1');
      openWindow('A', 'c2');
      typeInWindow('A', 'c1', 'Kael the Bold');
      await clickClose();

      fireEvent.click(screen.getByText('Tabs.closeTabDialog.closeWithoutSaving'));

      expect(flushes).toEqual([{ value: 'Kael the Bold', ownerAlive: true }]);
      expect(isOpen('A')).toBe(false);
      expect(peekInstance('A')).toBeUndefined();
      expect(mocks.notify).toHaveBeenCalledTimes(1);
      expect(mocks.notify.mock.calls[0]).toEqual([2, { kind: 'sheet', name: 'Kael the Bold' }]);
   });

   it('cancel keeps the tab with its windows closed, and Reopen restores them', async () => {
      renderWorkspace();
      openWindow('A', 'c1');
      openWindow('A', 'c2');
      typeInWindow('A', 'c2', 'Kael the Bold');
      await clickClose();

      fireEvent.click(screen.getByText('Common.cancel'));

      expect(isOpen('A')).toBe(true);
      expect(peekInstance('A')!.getState().character?.name).toBe('Kael the Bold');
      expect(keys()).toEqual([]);
      expect(mocks.notify).toHaveBeenCalledTimes(1);
      const [count, owner, reopen] = mocks.notify.mock.calls[0] as [number, unknown, () => void];
      expect([count, owner]).toEqual([2, { kind: 'sheet', name: 'Kael the Bold' }]);

      act(() => reopen());
      expect(keys()).toEqual(['characterCard:A:c1', 'characterCard:A:c2']);
   });

   it('closes a clean character at once and reports its windows', async () => {
      renderWorkspace();
      openWindow('A', 'c1');

      await clickClose();

      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(isOpen('A')).toBe(false);
      expect(mocks.notify).toHaveBeenCalledTimes(1);
      expect(mocks.notify.mock.calls[0]).toEqual([1, { kind: 'sheet', name: 'Kael' }]);
   });

   it('closes without a toast when the character owns no window', async () => {
      renderWorkspace();
      await clickClose();
      expect(isOpen('A')).toBe(false);
      expect(mocks.notify).not.toHaveBeenCalled();
   });

   it('drops a Reopen made after the tab was closed', async () => {
      renderWorkspace();
      openWindow('A', 'c1');
      typeInWindow('A', 'c1', 'Kael the Bold');
      await clickClose();
      fireEvent.click(screen.getByText('Common.cancel'));
      const reopen = mocks.notify.mock.calls[0][2] as () => void;

      act(() => useTabManagerStore.getState().actions.closeTab('A'));
      act(() => reopen());

      expect(keys()).toEqual([]);
   });

   it('counts a pending window edit when closed from the palette, and reports its windows once', async () => {
      renderWorkspace();
      openWindow('A', 'c1');
      typeInWindow('A', 'c1', 'Kael the Bold');

      await closeFromPalette();

      expect(flushes).toEqual([{ value: 'Kael the Bold', ownerAlive: true }]);
      expect(isOpen('A')).toBe(true);

      fireEvent.click(screen.getByText('Tabs.closeTabDialog.closeWithoutSaving'));
      expect(isOpen('A')).toBe(false);
      expect(mocks.notify.mock.calls).toEqual([[1, { kind: 'sheet', name: 'Kael the Bold' }]]);
   });

   it('a window flushing after its owner closed writes nothing and revives nothing', async () => {
      renderWorkspace();
      openWindow('A', 'c1');
      typeInWindow('A', 'c1', 'Kael the Bold');

      act(() => useTabManagerStore.getState().actions.closeTab('A'));

      expect(flushes).toEqual([{ value: 'Kael the Bold', ownerAlive: false }]);
      expect(peekInstance('A')).toBeUndefined();
      expect(mocks.notify.mock.calls[0]).toEqual([1, { kind: 'sheet', name: 'Kael' }]);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(await getCharacter('A')).toBeUndefined();
   });
});
