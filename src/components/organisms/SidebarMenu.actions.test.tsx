// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const saves = vi.hoisted(() => ({
   saveCharacterToDrawer: vi.fn(),
   saveCharacterAsToDrawer: vi.fn(),
   saveBoardToDrawer: vi.fn(),
   saveBoardAsToDrawer: vi.fn(),
   saveNoteToDrawer: vi.fn(),
   saveNoteAsToDrawer: vi.fn(),
   savePdfToDrawer: vi.fn(),
   saveMapToDrawer: vi.fn(),
   saveMapAsToDrawer: vi.fn(),
}));
const files = vi.hoisted(() => ({ exportCharacterSheet: vi.fn(), exportToFile: vi.fn(), exportPdfBytes: vi.fn(), triggerBlobDownload: vi.fn() }));
const { toast, exportPdfMarkup } = vi.hoisted(() => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
   exportPdfMarkup: vi.fn(),
}));
vi.mock('@/hooks/useSaveToDrawer', () => ({ useSaveToDrawer: () => saves }));
vi.mock('@/hooks/useSavePdfToDrawer', () => ({ useSavePdfToDrawer: () => saves }));
vi.mock('@/hooks/useSaveMapToDrawer', () => ({ useSaveMapToDrawer: () => saves }));
vi.mock('@/lib/utils/export-import', async (importOriginal) => ({ ...(await importOriginal<object>()), ...files }));
vi.mock('@/lib/pdf/pdfMarkupTransfer', async (importOriginal) => ({ ...(await importOriginal<object>()), exportPdfMarkup }));
vi.mock('react-hot-toast', () => ({ default: toast }));

// -- Library Imports --
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../messages/en.json';

// -- Component Imports --
import { SidebarMenu } from './SidebarMenu';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';

// -- Local Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { importBoard } from '@/lib/board/boardRepository';
import { getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { getOrCreateInstance, setActiveInstance } from '@/lib/character/characterStoreRegistry';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { putMapNode } from '@/lib/maps/mapRepository';
import { importNote } from '@/lib/notes/noteRepository';
import { getOrCreateNoteInstance } from '@/lib/notes/noteStoreRegistry';
import { getOrCreatePdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';
import { useMapStore } from '@/lib/stores/mapStore';
import { getWorkspaceKind, listWorkspaceKinds } from '@/lib/workspaceKind/registry';

// -- Type Imports --
import type { ActiveWindow } from '@/lib/character/activeWindow';
import type { Character } from '@/lib/types/character';
import type { PdfDocument } from '@/lib/types/pdf';

/* What each sidebar button runs: the saves, the exports with their messages, the mode toggles and the menu. */

const hasMaps = hasItemFeature('MAP');
const ID = 'actions-1';
const LABELS = en.WorkspacePage.SidebarMenu;
const NOTIFY = en.Notifications;

const character: Character = {
   id: ID, name: 'Hero', game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] },
};
const pdf: PdfDocument = { id: ID, title: 'Rules', assetHash: 'hash', coverAssetHash: null, pageCount: 4 };
const ink = { 'ink-1': { id: 'ink-1', kind: 'ink' as const, page: 1, color: '#fff', createdAt: 1, points: [0.1, 0.1], width: 0.01 } };

const handlers = {
   onExportNoteMarkdown: vi.fn(),
   onImportNoteMarkdownFile: vi.fn(async () => {}),
   onToggleEditing: vi.fn(),
   onToggleDrawer: vi.fn(),
   onToggleCollapse: vi.fn(),
   onOpenSettings: vi.fn(),
   onOpenWhatsNew: vi.fn(),
   onOpenHelp: vi.fn(),
};

function mount(activeWindow: ActiveWindow): void {
   render(
      <ActiveCharacterStoreContext.Provider value={getOrCreateInstance(ID)}>
         <SidebarMenu isEditing={false} isDrawerOpen={false} isCollapsed={false} activeWindow={activeWindow} findInDrawerItemId={null} {...handlers} />
      </ActiveCharacterStoreContext.Provider>,
   );
}
const press = (label: string) => fireEvent.click(screen.getByTitle(label));

const TABLES = ['notes', 'boards', 'boardItems', 'maps', 'items'] as const;

beforeAll(async () => {
   await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
   localStorage.clear();
   vi.clearAllMocks();
   getOrCreateInstance(ID).setState({ character });
   setActiveInstance(ID);
});

afterEach(async () => {
   cleanup();
   for (const file of Object.values(files)) file.mockReset();
   exportPdfMarkup.mockReset();
   for (const kind of listWorkspaceKinds()) {
      kind.instanceIds().forEach(kind.dispose);
      kind.activate(null);
   }
   await Promise.all(TABLES.map((table) => drawerDatabase[table].clear()));
});

it.each([
   ['PLAY_AREA', LABELS.saveToDrawer, 'saveCharacterToDrawer'],
   ['PLAY_AREA', LABELS.saveToDrawerAs, 'saveCharacterAsToDrawer'],
   ['BOARD', LABELS.saveBoardToDrawer, 'saveBoardToDrawer'],
   ['BOARD', LABELS.saveBoardToDrawerAs, 'saveBoardAsToDrawer'],
   ['NOTE', LABELS.saveNoteToDrawer, 'saveNoteToDrawer'],
   ['NOTE', LABELS.saveNoteToDrawerAs, 'saveNoteAsToDrawer'],
   ['PDF', LABELS.savePdfToDrawer, 'savePdfToDrawer'],
   ...(hasMaps ? [['MAP', LABELS.saveMapToDrawer, 'saveMapToDrawer'], ['MAP', LABELS.saveMapToDrawerAs, 'saveMapAsToDrawer']] as const : []),
] as const)('on %s, "%s" runs %s alone', (activeWindow, label, save) => {
   mount(activeWindow);
   press(label);
   expect(Object.entries(saves).filter(([, spy]) => spy.mock.calls.length).map(([name]) => name)).toEqual([save]);
});

describe('exports', () => {
   it('exports the character', async () => {
      mount('PLAY_AREA');
      press(LABELS.exportCharacter);
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith(NOTIFY.character.exported));
      expect(files.exportCharacterSheet).toHaveBeenCalledWith(character);

      files.exportCharacterSheet.mockRejectedValueOnce(new Error('full'));
      press(LABELS.exportCharacter);
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(NOTIFY.general.exportError));
   });

   it('opens the pdf export of the sheet', () => {
      mount('PLAY_AREA');
      press(LABELS.exportCharacterPdf);
      expect(useAppGeneralStateStore.getState().isExportPdfDialogOpen).toBe(true);
      useAppGeneralStateStore.getState().actions.setExportPdfDialogOpen(false);
   });

   it('exports the board from its rows', async () => {
      await importBoard({ id: ID, name: 'Table', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1, items: [], drawerItemId: 'item-1' });
      await getOrCreateBoardInstance(ID).getState().actions.hydrate(ID);
      getWorkspaceKind('board')!.activate(ID);
      mount('BOARD');
      press(LABELS.exportBoard);
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith(NOTIFY.board.exported));
      expect(files.exportToFile).toHaveBeenCalledWith(expect.objectContaining({ id: ID, name: 'Table' }), 'FULL_BOARD', 'NEUTRAL', expect.stringContaining('Table'), undefined, undefined);

      files.exportToFile.mockRejectedValueOnce(new Error('full'));
      press(LABELS.exportBoard);
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(NOTIFY.general.exportError));
   });

   it('exports the note, and hands Markdown to the page', async () => {
      await importNote({ id: ID, title: 'Lore', body: '' }, null);
      await getOrCreateNoteInstance(ID).getState().actions.hydrate(ID);
      getWorkspaceKind('note')!.activate(ID);
      mount('NOTE');
      press(LABELS.exportNote);
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith(NOTIFY.note.exported));
      expect(files.exportToFile).toHaveBeenCalledWith(expect.objectContaining({ id: ID }), 'NOTE', 'NEUTRAL', expect.stringContaining('Lore'));

      press(LABELS.exportNoteMarkdown);
      expect(handlers.onExportNoteMarkdown).toHaveBeenCalledTimes(1);
   });

   it.runIf(hasMaps)('exports the map', async () => {
      await putMapNode({ id: ID, name: 'City', parentMapId: null, order: 0, imageAssetHash: null, dims: null, viewport: null, createdAt: 1, updatedAt: 1 });
      getWorkspaceKind('map')!.activate(ID);
      mount('MAP');
      press(LABELS.exportMap);
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith(NOTIFY.map.fileExported));
      expect(files.triggerBlobDownload).toHaveBeenCalledWith(expect.stringContaining('City'), expect.any(Blob));

      files.triggerBlobDownload.mockImplementationOnce(() => { throw new Error('full'); });
      press(LABELS.exportMap);
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith(NOTIFY.general.exportError));
   });

   it('exports the pdf, and its annotations once it has some', async () => {
      const store = getOrCreatePdfInstance(ID);
      store.setState({ pdfId: ID, doc: pdf });
      getWorkspaceKind('pdf')!.activate(ID);
      mount('PDF');
      press(LABELS.exportPdf);
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith(NOTIFY.pdf.exported));
      expect(files.exportPdfBytes).toHaveBeenCalledWith(pdf, 'Rules');

      press(LABELS.exportPdfAnnotations);
      expect(toast).toHaveBeenCalledWith(NOTIFY.pdf.noAnnotations);
      expect(exportPdfMarkup).not.toHaveBeenCalled();

      const marked = { ...pdf, annotations: ink };
      store.setState({ doc: marked });
      press(LABELS.exportPdfAnnotations);
      expect(exportPdfMarkup).toHaveBeenCalledWith(marked, 'Rules');
      expect(toast.success).toHaveBeenCalledWith(NOTIFY.pdf.markupExported);
   });

   it.each([
      ['BOARD', LABELS.exportBoard],
      ['NOTE', LABELS.exportNote],
      ...(hasMaps ? [['MAP', LABELS.exportMap]] as const : []),
      ['PDF', LABELS.exportPdf],
      ['PDF', LABELS.exportPdfAnnotations],
   ] as const)('stays silent on %s with nothing loaded ("%s")', async (activeWindow, label) => {
      mount(activeWindow);
      press(label);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect([toast, toast.success, toast.error].flatMap((spy) => spy.mock.calls)).toEqual([]);
   });
});

it('asks the reader to apply a markup file', () => {
   const requestPdfMarkupApply = vi.spyOn(useAppGeneralStateStore.getState().actions, 'requestPdfMarkupApply').mockImplementation(() => {});
   mount('PDF');
   press(LABELS.applyPdfAnnotations);
   expect(requestPdfMarkupApply).toHaveBeenCalledTimes(1);
});

it.runIf(hasMaps)('toggles the edit mode of the sheet and of the map', () => {
   const toggleMapMode = vi.spyOn(useMapStore.getState().actions, 'toggleMapMode').mockImplementation(() => {});
   mount('PLAY_AREA');
   press(LABELS.editMode);
   expect([handlers.onToggleEditing.mock.calls.length, toggleMapMode.mock.calls.length]).toEqual([1, 0]);
   cleanup();
   mount('MAP');
   press(LABELS.editMode);
   expect([handlers.onToggleEditing.mock.calls.length, toggleMapMode.mock.calls.length]).toEqual([1, 1]);
});

it('returns to the menu and keeps the tabs', () => {
   useTabManagerStore.setState({ openTabs: [{ id: ID, type: 'character' }], activeTabId: ID });
   mount('PLAY_AREA');
   press(LABELS.openMenu);
   expect(useTabManagerStore.getState()).toMatchObject({ openTabs: [{ id: ID }], activeTabId: null });
});

it('opens the shared panels and pages', () => {
   mount('MAIN_MENU');
   for (const label of [en.Common.drawer, LABELS.settings, en.Common.whatSNew, en.Common.help]) press(label);
   expect([handlers.onToggleDrawer, handlers.onOpenSettings, handlers.onOpenWhatsNew, handlers.onOpenHelp].map((spy) => spy.mock.calls.length)).toEqual([1, 1, 1, 1]);
});
