// @vitest-environment jsdom

// -- Testing Imports --
import { Profiler } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

// -- Library Imports --
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../messages/en.json';

// -- Component Imports --
import { SidebarMenu } from './SidebarMenu';
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';

// -- Local Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { getOrCreateInstance } from '@/lib/character/characterStoreRegistry';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { useMapStore } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { ComponentProps } from 'react';
import type { ActiveWindow } from '@/lib/character/activeWindow';
import type { BoardItem } from '@/lib/types/board';
import type { Character } from '@/lib/types/character';

/*
 * What the sidebar shows for each surface: every section with its padding and anchor, and every button with its
 * label, icon, rank, on state, disabled state and anchor, in order. Also pins that a store another surface owns never
 * re-renders it.
 */

const hasMaps = hasItemFeature('MAP');
const SURFACES: ActiveWindow[] = ['MAIN_MENU', 'PLAY_AREA', 'BOARD', 'NOTE', 'PDF', ...(hasMaps ? ['MAP'] as const : [])];

const character: Character = {
   id: 'layout-character', name: 'Hero', game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] },
};
const pin: BoardItem = { id: 'pin', kind: 'pin', x: 0, y: 0, width: 10, height: 10, z: 0, content: { kind: 'pin', color: '#ffffff' } };

type Props = ComponentProps<typeof SidebarMenu>;
const noop = () => {};
const propsFor = (overrides: Partial<Props>): Props => ({
   isEditing: false,
   isDrawerOpen: false,
   isCollapsed: false,
   activeWindow: 'MAIN_MENU',
   findInDrawerItemId: null,
   onExportNoteMarkdown: noop,
   onImportNoteMarkdownFile: async () => {},
   onToggleEditing: noop,
   onToggleDrawer: noop,
   onToggleCollapse: noop,
   onOpenSettings: noop,
   onOpenWhatsNew: noop,
   onOpenHelp: noop,
   ...overrides,
});

const sheet = () => getOrCreateInstance('layout-character');
const board = () => getOrCreateBoardInstance('layout-board');

function tree(overrides: Partial<Props>) {
   return (
      <ActiveCharacterStoreContext.Provider value={sheet()}>
         <ActiveBoardStoreContext.Provider value={overrides.activeWindow === 'BOARD' ? board() : null}>
            <SidebarMenu {...propsFor(overrides)} />
         </ActiveBoardStoreContext.Provider>
      </ActiveCharacterStoreContext.Provider>
   );
}

const RANK_CLASSES = { filled: 'bg-primary', danger: 'text-danger' };

function describeButton(button: HTMLButtonElement): string {
   const rank = Object.entries(RANK_CLASSES).find(([, name]) => button.classList.contains(name))?.[0] ?? 'plain';
   const on = button.getAttribute('aria-pressed') === 'true' && 'on';
   const icon = [...button.querySelector('svg')!.classList].filter((name) => name.startsWith('lucide-')).join(' ');
   const label = button.querySelector('span')?.textContent;
   expect(button.title).toBe(label);
   return [label, icon, rank, on, button.disabled && 'disabled', button.dataset.tutorial && `#${button.dataset.tutorial}`].filter(Boolean).join(' | ');
}

/** The sidebar as indented lines, a section followed by its buttons. The header is left out. */
function readSidebar(): string {
   const sections = [...document.querySelectorAll<HTMLElement>('aside section')].slice(1);
   return sections.flatMap((section) => {
      const anchor = section.dataset.tutorial ? `#${section.dataset.tutorial} ` : '';
      return [`section ${anchor}[${section.className}]`, ...[...section.querySelectorAll('button')].map((button) => `   ${describeButton(button)}`)];
   }).join('\n');
}

beforeAll(async () => {
   await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
   localStorage.clear();
   sheet().setState({ character });
   board().setState({ boardId: 'layout-board', items: { pin } });
   useMapStore.setState({ viewLocked: false });
});

afterEach(async () => {
   cleanup();
   await drawerDatabase.items.clear();
});

describe.each(SURFACES)('the sidebar on %s', (activeWindow) => {
   it.each([false, true])('lists its sections and buttons (collapsed: %s)', (isCollapsed) => {
      render(tree({ activeWindow, isCollapsed }));
      expect(readSidebar()).toMatchSnapshot();
   });
});

describe('the states that change a button', () => {
   const buttonLine = (label: string) => readSidebar().split('\n').filter((line) => line.trim().startsWith(`${label} |`));

   it('shows the sheet edit mode', () => {
      const { rerender } = render(tree({ activeWindow: 'PLAY_AREA', isEditing: false }));
      expect(buttonLine('Edit Mode')).toEqual(['   Edit Mode | lucide-square-pen | plain | #edit-mode-toggle']);
      rerender(tree({ activeWindow: 'PLAY_AREA', isEditing: true }));
      expect(buttonLine('Edit Mode')).toEqual(['   Edit Mode | lucide-square-pen | plain | on | #edit-mode-toggle']);
   });

   it.runIf(hasMaps)('shows the map view and edit modes', () => {
      render(tree({ activeWindow: 'MAP' }));
      const modeLine = () => readSidebar().split('\n').filter((line) => line.includes('#map-mode-toggle'));
      expect(modeLine()).toEqual(['   Edit Mode | lucide-pencil | plain | on | #map-mode-toggle']);
      act(() => useMapStore.setState({ viewLocked: true }));
      expect(modeLine()).toEqual(['   View Mode | lucide-eye | plain | #map-mode-toggle']);
   });

   it('disables the reset with no character', () => {
      sheet().setState({ character: null });
      render(tree({ activeWindow: 'PLAY_AREA' }));
      expect(document.querySelector<HTMLButtonElement>('[data-tutorial="reset-character-button"]')!.disabled).toBe(true);
      act(() => sheet().setState({ character }));
      expect(document.querySelector<HTMLButtonElement>('[data-tutorial="reset-character-button"]')!.disabled).toBe(false);
   });

   it('disables the clear on an empty board', () => {
      render(tree({ activeWindow: 'BOARD' }));
      const clear = () => screen.getByTitle<HTMLButtonElement>(en.WorkspacePage.SidebarMenu.clearBoard);
      expect(clear().disabled).toBe(false);
      act(() => board().setState({ items: {} }));
      expect(clear().disabled).toBe(true);
   });

   it.each(SURFACES)('offers Find in Drawer under the panel toggles of a saved item on %s', async (activeWindow) => {
      await drawerDatabase.items.put({
         id: 'saved', parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'LEGENDS', type: 'FULL_CHARACTER_SHEET', name: 'Hero', createdAt: 0, updatedAt: 0, content: character,
      });
      const { rerender } = render(tree({ activeWindow }));
      const before = readSidebar().split('\n');
      rerender(tree({ activeWindow, findInDrawerItemId: 'saved' }));
      await screen.findByTitle(en.Common.findInDrawer);

      const after = readSidebar().split('\n');
      expect(after.slice(4, 6)).toEqual([
         expect.stringMatching(/^section \[.*py-2.*px-2.*\]$/),
         `   ${en.Common.findInDrawer} | lucide-folder-search | plain`,
      ]);
      expect([...after.slice(0, 4), ...after.slice(6)]).toEqual(before);
   });

   it('clears the board only once confirmed', () => {
      const deleteItems = vi.spyOn(board().getState().actions, 'deleteItems').mockResolvedValue(undefined);
      const { clearBoard, clearBoardConfirmTitle, clearBoardConfirmDescription, clearBoardConfirmButton } = en.WorkspacePage.SidebarMenu;
      render(tree({ activeWindow: 'BOARD' }));

      fireEvent.click(screen.getByTitle(clearBoard));
      expect(screen.getByRole('alertdialog').textContent).toBe(`${clearBoardConfirmTitle}${clearBoardConfirmDescription}${en.Common.cancel}${clearBoardConfirmButton}`);
      fireEvent.click(screen.getByText(en.Common.cancel));
      expect(deleteItems).not.toHaveBeenCalled();

      fireEvent.click(screen.getByTitle(clearBoard));
      fireEvent.click(screen.getByText(clearBoardConfirmButton));
      expect(deleteItems).toHaveBeenCalledWith(['pin']);
   });
});

describe('what re-renders the sidebar', () => {
   /** The commits of the sidebar on `activeWindow` while `change` runs. */
   function commitsDuring(activeWindow: ActiveWindow, change: () => void): number {
      let commits = 0;
      render(<Profiler id="sidebar" onRender={() => { commits += 1; }}>{tree({ activeWindow })}</Profiler>);
      commits = 0;
      act(change);
      return commits;
   }

   it.each(SURFACES)('counts the map mode on a map alone (%s)', (activeWindow) => {
      const commits = commitsDuring(activeWindow, () => useMapStore.setState({ viewLocked: true }));
      expect(commits > 0).toBe(activeWindow === 'MAP');
   });

   it.each(SURFACES)('counts the board items on a board alone (%s)', (activeWindow) => {
      const commits = commitsDuring(activeWindow, () => board().setState({ items: {} }));
      expect(commits > 0).toBe(activeWindow === 'BOARD');
   });
});
