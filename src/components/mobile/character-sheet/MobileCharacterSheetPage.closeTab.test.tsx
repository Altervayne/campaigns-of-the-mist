// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';

/*
 * Closing the active tab on a phone, over the real tab manager, registries and tables. Only the active tab is
 * loaded after a boot, so its neighbour has to be read before it can be shown.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('@/components/mobile/character-sheet/MobileCharacterSheet', () => ({ default: () => <div data-testid="sheet" /> }));
vi.mock('@/components/mobile/character-sheet/MobileNoteSurface', () => ({ default: () => <div data-testid="note" /> }));
vi.mock('@/components/mobile/character-sheet/MobileWorkspaceSwitcher', () => ({ MobileWorkspaceSwitcher: () => null }));
vi.mock('@/components/mobile/menu/MobileMainMenu', () => ({ default: () => <div data-testid="menu" /> }));
vi.mock('@/components/mobile/menu/MobileAddCard', () => ({ default: () => null }));
vi.mock('@/components/mobile/menu/MobileBottomTabs', () => ({ default: () => null }));
vi.mock('@/components/mobile/menu/MobileFAB', () => ({ default: () => null }));
vi.mock('@/components/mobile/dice/MobileDiceTraySheet', () => ({ MobileDiceTraySheet: () => null }));

// -- Local Imports --
import MobileCharacterSheetPage from './MobileCharacterSheetPage';
import { ActiveCharacterStoreProvider } from '@/lib/character/ActiveCharacterStoreProvider';
import { saveCharacter } from '@/lib/character/characterRepository';
import { getActiveCharacterStore } from '@/lib/character/characterStoreRegistry';
import { __resetMobileKeepAliveForTest, runCharacterBoot, useTabManagerStore } from '@/lib/character/tabManagerStore';
import { readWorkspace, writeWorkspace } from '@/lib/character/workspaceSession';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { importNote } from '@/lib/notes/noteRepository';
import * as noteRepository from '@/lib/notes/noteRepository';
import { listWorkspaceKinds } from '@/lib/workspaceKind/registry';
import * as deviceTypeModule from '@/hooks/useDeviceType';

// -- Type Imports --
import type { OpenTab } from '@/lib/character/tabManagerStore';
import type { Character } from '@/lib/types/character';

const character = (id: string): Character => ({
   id, name: id, game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] },
});
const HERO: OpenTab = { id: 'hero', type: 'character' };
const ALLY: OpenTab = { id: 'ally', type: 'character' };
const NOTE: OpenTab = { id: 'note', type: 'note' };

const manager = () => useTabManagerStore.getState();
const close = (id: string) => act(() => manager().actions.mobileCloseTab(id));

async function bootOn(tabs: OpenTab[]) {
   writeWorkspace({ openTabs: tabs, activeId: tabs[0].id });
   await runCharacterBoot();
   const menuShown = vi.fn();
   render(<ActiveCharacterStoreProvider><MobileCharacterSheetPage /></ActiveCharacterStoreProvider>);
   const observer = new MutationObserver(() => { if (screen.queryByTestId('menu')) menuShown(); });
   observer.observe(document.body, { childList: true, subtree: true });
   return menuShown;
}

beforeEach(async () => {
   localStorage.clear();
   __resetMobileKeepAliveForTest();
   vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('mobile');
   await Promise.all([drawerDatabase.characters.clear(), drawerDatabase.notes.clear()]);
   await saveCharacter(character('hero'));
   await saveCharacter(character('ally'));
   await importNote({ id: 'note', title: 'note', body: '' }, null);
});

afterEach(() => {
   cleanup();
   vi.restoreAllMocks();
   for (const kind of listWorkspaceKinds()) kind.instanceIds().forEach(kind.dispose);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null, mobileLandingTabId: null });
});

describe('closing the active tab', () => {
   it('stays on the sheet and shows a character that was not loaded', async () => {
      const menuShown = await bootOn([HERO, ALLY]);
      expect(screen.getByTestId('sheet')).toBeTruthy();
      await close('hero');
      expect(screen.getByTestId('sheet')).toBeTruthy();
      expect(getActiveCharacterStore()?.getState().character?.name).toBe('ally');
      expect(menuShown).not.toHaveBeenCalled();
   });

   it('stays on the sheet and shows a note that was not loaded', async () => {
      const menuShown = await bootOn([HERO, NOTE]);
      await close('hero');
      expect(screen.getByTestId('note')).toBeTruthy();
      expect(menuShown).not.toHaveBeenCalled();
   });

   it.each<OpenTab['type']>(['board', 'pdf', 'map'])('goes to the menu when only a %s is left', async (type) => {
      await bootOn([HERO, { id: 'desktop', type }]);
      await close('hero');
      expect(screen.getByTestId('menu')).toBeTruthy();
      expect(manager()).toMatchObject({ activeTabId: null, mobileLandingTabId: null });
   });

   it('goes to the menu when it was the last one', async () => {
      await bootOn([HERO]);
      await close('hero');
      expect(screen.getByTestId('menu')).toBeTruthy();
   });

   it('goes to the menu when the neighbour is gone, and forgets the closed tab', async () => {
      await bootOn([HERO, { id: 'gone', type: 'character' }]);
      await close('hero');
      expect(screen.getByTestId('menu')).toBeTruthy();
      expect(readWorkspace()).toEqual({ openTabs: [{ id: 'gone', type: 'character' }], activeId: null });
   });

   it.each([
      ['every read fails', 0],
      ['the note store cannot read it', 1],
   ])('goes to the menu when the neighbour cannot be read: %s', async (_name, readsBefore) => {
      await bootOn([HERO, NOTE]);
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { getNote } = noteRepository;
      let reads = 0;
      vi.spyOn(noteRepository, 'getNote').mockImplementation((id) => (reads++ < readsBefore ? getNote(id) : Promise.reject(new Error('unreadable'))));
      await close('hero');
      expect(screen.getByTestId('menu')).toBeTruthy();
      expect(manager()).toMatchObject({ activeTabId: null, mobileLandingTabId: null });
   });

   it('shows the tab picked while the neighbour was still loading', async () => {
      const menuShown = await bootOn([HERO, ALLY, NOTE]);
      await act(async () => {
         await Promise.all([manager().actions.mobileCloseTab('hero'), manager().actions.mobileSetActiveTab('note')]);
      });
      expect(screen.getByTestId('note')).toBeTruthy();
      expect(manager()).toMatchObject({ activeTabId: 'note', mobileLandingTabId: null });
      expect(menuShown).not.toHaveBeenCalled();
   });
});

it('returns to the menu on Close Sheet, with the neighbour ready behind it', async () => {
   await bootOn([HERO, ALLY]);
   act(() => manager().actions.mobileCloseSheet());
   expect(screen.getByTestId('menu')).toBeTruthy();
   await waitFor(() => expect(manager().activeTabId).toBe('ally'));
   expect(screen.getByTestId('menu')).toBeTruthy();
});
