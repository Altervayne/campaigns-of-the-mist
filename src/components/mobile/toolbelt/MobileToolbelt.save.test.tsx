// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

// -- Component Imports --
import MobileToolbelt from './MobileToolbelt';
import { ActiveCharacterStoreProvider } from '@/lib/character/ActiveCharacterStoreProvider';

// -- Local Imports --
import toast from 'react-hot-toast';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { getActiveCharacterStore, getCharacterInstanceIds, disposeInstance } from '@/lib/character/characterStoreRegistry';
import { discardPersistenceHandle } from '@/lib/character/characterPersistence';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';

// -- Type Imports --
import type { Character } from '@/lib/types/character';

/*
 * The phone's character saves end to end, from the toolbelt tile to the drawer row, against the real stores and
 * fake-indexeddb. Only translation and toasts are stubbed.
 */

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
   id: 'hero', name: 'Hero', game: 'LEGENDS', cards: [], journals: [], sheetLayout: [],
   trackers: { statuses: [], storyTags: [], storyThemes: [] }, ...overrides,
});

const live = () => getActiveCharacterStore()!.getState();
const openIds = () => useTabManagerStore.getState().openTabs.map((tab) => tab.id);
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

/** Opens `character` on the phone and renders its toolbelt. */
function open(character: Character, drawerItemId?: string): void {
   useTabManagerStore.getState().actions.mobileOpenCharacter(character, drawerItemId);
   render(
      <ActiveCharacterStoreProvider>
         <MobileToolbelt mode="side-panel" context={{ type: 'none' }} isOpen onOpenChange={() => {}} />
      </ActiveCharacterStoreProvider>,
   );
}

async function fileItem(id: string, content: Character): Promise<void> {
   await drawerDatabase.items.put({
      id, parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: content.game, type: 'FULL_CHARACTER_SHEET',
      name: content.name, createdAt: 0, updatedAt: 0, content,
   });
}

const press = (label: string) => fireEvent.click(screen.getByText(label));
const nameInput = () => screen.findByPlaceholderText('MobileSaveToDrawerSheet.placeholder');
async function confirmName(name: string): Promise<void> {
   fireEvent.change(await nameInput(), { target: { value: name } });
   press('MobileSaveToDrawerSheet.confirm');
}

beforeEach(async () => {
   localStorage.clear();
   await Promise.all([drawerDatabase.characters.clear(), drawerDatabase.items.clear(), drawerDatabase.folders.clear()]);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   useDrawerStore.setState({ pendingItem: null, currentFolderId: null });
   vi.clearAllMocks();
});

afterEach(async () => {
   cleanup();
   vi.restoreAllMocks();
   for (const id of getCharacterInstanceIds()) { discardPersistenceHandle(id); disposeInstance(id); }
   await settle();
});

describe('Save Character on the phone', () => {
   it('names a first save, files the item, then links the character and marks it clean', async () => {
      open(makeCharacter());
      press('Toolbelt.saveCharacter');
      await nameInput();
      // Nothing is linked, claimed, or handed to the desktop naming window while the name is pending.
      expect(live().character?.drawerItemId).toBeUndefined();
      expect(live().hasUnsavedChanges).toBe(true);
      expect(useDrawerStore.getState().pendingItem).toBeNull();
      expect(toast.success).not.toHaveBeenCalled();

      await confirmName('Saved Hero');
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());

      const [item] = await drawerDatabase.items.toArray();
      expect(item).toMatchObject({ name: 'Saved Hero', type: 'FULL_CHARACTER_SHEET', content: { id: 'hero', drawerItemId: item.id } });
      expect(live().character).toMatchObject({ id: 'hero', drawerItemId: item.id });
      expect(live().hasUnsavedChanges).toBe(false);
   });

   it('overwrites the same item on the next save, and is clean again', async () => {
      await fileItem('item-1', makeCharacter({ drawerItemId: 'item-1' }));
      open(makeCharacter(), 'item-1');
      live().actions.updateCharacterName('Renamed');
      expect(live().hasUnsavedChanges).toBe(true);

      press('Toolbelt.saveCharacter');
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());

      const items = await drawerDatabase.items.toArray();
      expect(items).toHaveLength(1);
      expect(items[0].content).toMatchObject({ name: 'Renamed' });
      expect(live().hasUnsavedChanges).toBe(false);
   });

   it('leaves the character unlinked and unsaved when the name is cancelled', async () => {
      open(makeCharacter());
      press('Toolbelt.saveCharacter');
      await nameInput();
      press('Common.cancel');
      await settle();

      expect(await drawerDatabase.items.count()).toBe(0);
      expect(live().character?.drawerItemId).toBeUndefined();
      expect(live().hasUnsavedChanges).toBe(true);
      expect(toast.success).not.toHaveBeenCalled();
   });

   it('leaves the character unlinked and unsaved when the item cannot be added', async () => {
      open(makeCharacter());
      vi.spyOn(drawerDatabase.items, 'add').mockRejectedValue(new Error('quota'));
      vi.spyOn(drawerDatabase.items, 'put').mockRejectedValue(new Error('quota'));
      press('Toolbelt.saveCharacter');
      await confirmName('Hero');
      await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());

      expect(live().character?.drawerItemId).toBeUndefined();
      expect(live().hasUnsavedChanges).toBe(true);
      expect(toast.success).not.toHaveBeenCalled();
   });

   it('saves a character stuck with a dangling link, keeping its id', async () => {
      open(makeCharacter(), 'never-existed');
      press('Toolbelt.saveCharacter');
      await nameInput();
      expect(live().hasUnsavedChanges).toBe(true);
      await confirmName('Hero');
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());

      const [item] = await drawerDatabase.items.toArray();
      expect(live().character).toMatchObject({ id: 'hero', drawerItemId: item.id });
      expect(live().hasUnsavedChanges).toBe(false);
   });
});

describe('Save As on the phone', () => {
   it('forks a saved character and leaves the original item alone', async () => {
      const saved = makeCharacter({ drawerItemId: 'item-1' });
      await fileItem('item-1', saved);
      open(saved, 'item-1');
      press('Toolbelt.saveCharacterAs');
      await confirmName('Copy');
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());

      expect(await drawerDatabase.items.count()).toBe(2);
      expect((await drawerDatabase.items.get('item-1'))!.content).toEqual(saved);
      const fork = live().character!;
      expect(fork.id).not.toBe('hero');
      expect((await drawerDatabase.items.get(fork.drawerItemId!))?.name).toBe('Copy');
      expect(live().hasUnsavedChanges).toBe(false);
      expect(openIds()).toEqual([fork.id]);
   });

   it('leaves the original open, linked, and unsaved when cancelled or when the item cannot be added', async () => {
      await fileItem('item-1', makeCharacter({ drawerItemId: 'item-1' }));
      open(makeCharacter(), 'item-1');
      live().actions.updateCharacterName('Edited');

      press('Toolbelt.saveCharacterAs');
      await nameInput();
      press('Common.cancel');
      await waitFor(() => expect(screen.queryByPlaceholderText('MobileSaveToDrawerSheet.placeholder')).toBeNull());
      expect(live().character).toMatchObject({ id: 'hero', name: 'Edited', drawerItemId: 'item-1' });

      vi.spyOn(drawerDatabase.items, 'add').mockRejectedValue(new Error('quota'));
      vi.spyOn(drawerDatabase.items, 'put').mockRejectedValue(new Error('quota'));
      press('Toolbelt.saveCharacterAs');
      await confirmName('Copy');
      await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());

      expect(live().character).toMatchObject({ id: 'hero', name: 'Edited', drawerItemId: 'item-1' });
      expect(live().hasUnsavedChanges).toBe(true);
      expect(await drawerDatabase.items.count()).toBe(1);
   });

   it('keeps the id of a character with a dangling link, so references to it still resolve', async () => {
      open(makeCharacter(), 'never-existed');
      press('Toolbelt.saveCharacterAs');
      await confirmName('Hero');
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());

      expect(live().character?.id).toBe('hero');
      expect(await drawerDatabase.items.count()).toBe(1);
   });
});

describe('Close Sheet on the phone', () => {
   it('names, saves, and only then closes when the linked item is missing', async () => {
      open(makeCharacter(), 'never-existed');
      press('Toolbelt.closeSheet');
      // A clean flag over a missing item must not read as saved.
      fireEvent.click(await screen.findByText('Toolbelt.closeSheetSaveAndCloseButton'));
      await nameInput();
      expect(openIds()).toEqual(['hero']);

      await confirmName('Hero');
      await waitFor(() => expect(openIds()).toEqual([]));
      expect(await drawerDatabase.items.count()).toBe(1);
   });

   it('stays open when the naming of a Save & Close is cancelled, and forgets the close', async () => {
      open(makeCharacter(), 'never-existed');
      press('Toolbelt.closeSheet');
      fireEvent.click(await screen.findByText('Toolbelt.closeSheetSaveAndCloseButton'));
      await nameInput();
      press('Common.cancel');
      await waitFor(() => expect(screen.queryByPlaceholderText('MobileSaveToDrawerSheet.placeholder')).toBeNull());
      expect(openIds()).toEqual(['hero']);
      expect(live().hasUnsavedChanges).toBe(true);

      press('Toolbelt.saveCharacter');
      await confirmName('Hero');
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
      expect(openIds()).toEqual(['hero']);
   });

   it('saves a never-saved character from the prompt and keeps the sheet open', async () => {
      open(makeCharacter());
      press('Toolbelt.closeSheet');
      fireEvent.click(await screen.findByText('Toolbelt.closeSheetUnsavedSaveButton'));
      await confirmName('Hero');
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());

      expect(openIds()).toEqual(['hero']);
      expect(live().hasUnsavedChanges).toBe(false);
   });
});
