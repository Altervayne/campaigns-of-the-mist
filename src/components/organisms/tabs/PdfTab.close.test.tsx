// @vitest-environment jsdom

// -- Library Imports --
import { DndContext } from '@dnd-kit/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

/*
 * Closing a pdf drops its instance and its row, and with them any annotation that is not stored elsewhere. The
 * close saves first, and asks only when that fails or the drawer item is gone. Runs over the real tab manager, pdf registry and tables.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/pdf/pdfAssetRepository', () => ({ getPdfBlob: vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(4) })) }));
vi.mock('@/lib/pdf/pdfjsLoader', () => ({
   loadPdfjs: vi.fn(async () => ({ getDocument: () => ({ promise: Promise.resolve({ numPages: 4 }), destroy: async () => {} }) })),
}));

// -- Local Imports --
import { PdfTab } from './PdfTab';
import { ActiveCharacterStoreProvider } from '@/lib/character/ActiveCharacterStoreProvider';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { getItem } from '@/lib/drawer/drawerRepository';
import { getPdf, importPdf, patchPdf } from '@/lib/pdf/pdfRepository';
import { disposePdfInstance, getOrCreatePdfInstance, peekPdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { flushAll } from '@/lib/workspaceKind/flushAll';
import { useSaveToDrawer } from '@/hooks/useSaveToDrawer';

// -- Type Imports --
import type { PdfDocument } from '@/lib/types/pdf';
import type { PdfInk } from '@/lib/types/pdfAnnotation';

const pdf: PdfDocument = { id: 'pdf-1', title: 'Rules', assetHash: 'hash', coverAssetHash: null, pageCount: 4 };
const ink: PdfInk = { id: 'ink-1', kind: 'ink', page: 1, color: '#ff0000', createdAt: 1, points: [0.1, 0.1], width: 0.01 };

const manager = () => useTabManagerStore.getState();
const isOpen = () => manager().openTabs.some((tab) => tab.id === 'pdf-1');
const savedAnnotations = async () => ((await getItem('item-1'))?.content as PdfDocument).annotations;

/** Makes every write to the pdf's row fail until the returned call. */
function breakSaves(): () => void {
   vi.spyOn(console, 'error').mockImplementation(() => {});
   const fail = () => { throw new Error('disk full'); };
   const updating = drawerDatabase.pdfDocs.hook('updating');
   updating.subscribe(fail);
   return () => updating.unsubscribe(fail);
}

function TabStrip() {
   const tabs = useTabManagerStore((state) => state.openTabs);
   return tabs.map((tab) => <PdfTab key={tab.id} tab={tab} isActive={false} />);
}

const routes = {
   'the tab button': () => { fireEvent.click(screen.getByLabelText('Tabs.closeTab')); },
   'the command palette': () => { act(() => manager().actions.closeActiveTab()); },
};

let mend = () => {};

beforeEach(async () => {
   await Promise.all([drawerDatabase.pdfDocs.clear(), drawerDatabase.items.clear()]);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null, pendingCloseTabId: null });
   await drawerDatabase.items.put({
      id: 'item-1', parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'NEUTRAL', type: 'PDF', name: 'Rules', createdAt: 0, updatedAt: 0, content: pdf,
   });
   await importPdf(pdf, 'item-1');
   await manager().actions.openPdfTab('pdf-1');
   render(<DndContext><TabStrip /></DndContext>);
   act(() => getOrCreatePdfInstance('pdf-1').getState().actions.addAnnotation(ink));
});

afterEach(() => {
   mend();
   mend = () => {};
   cleanup();
   vi.restoreAllMocks();
   disposePdfInstance('pdf-1');
   useTabManagerStore.setState({ openTabs: [], activeTabId: null, pendingCloseTabId: null });
});

describe.each(Object.entries(routes))('closing a pdf from %s', (_name, close) => {
   it('closes quietly once its annotations are saved', async () => {
      close();
      await waitFor(() => expect(isOpen()).toBe(false));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(await savedAnnotations()).toEqual({ 'ink-1': ink });
      await waitFor(async () => expect(await getPdf('pdf-1')).toBeUndefined());
   });

   it('asks when they cannot be saved, keeps them on cancel, and closes quietly after a save works', async () => {
      mend = breakSaves();
      close();
      await screen.findByRole('alertdialog');
      expect(isOpen()).toBe(true);

      fireEvent.click(screen.getByRole('button', { name: 'Common.cancel' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(peekPdfInstance('pdf-1')?.getState().doc?.annotations).toEqual({ 'ink-1': ink });

      mend();
      close();
      await waitFor(() => expect(isOpen()).toBe(false));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(await savedAnnotations()).toEqual({ 'ink-1': ink });
   });
});

describe('closing a pdf whose drawer item was deleted while it was open', () => {
   const closeTab = routes['the tab button'];

   beforeEach(async () => { await drawerDatabase.items.clear(); });

   it('asks when it has annotations, although all of them are stored', async () => {
      expect(await flushAll()).toEqual([]);
      closeTab();
      await screen.findByRole('alertdialog');
      expect(isOpen()).toBe(true);

      fireEvent.click(screen.getByRole('button', { name: 'Common.cancel' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(peekPdfInstance('pdf-1')?.getState().doc?.annotations).toEqual({ 'ink-1': ink });
   });

   it('closes for good when the user goes on', async () => {
      closeTab();
      await screen.findByRole('alertdialog');
      fireEvent.click(screen.getByRole('button', { name: 'Tabs.closeTabDialog.closeWithoutSaving' }));
      await waitFor(() => expect(isOpen()).toBe(false));
      await waitFor(async () => expect(await getPdf('pdf-1')).toBeUndefined());
   });

   it('files it again with its annotations on Save, then closes quietly', async () => {
      const { result } = renderHook(() => useSaveToDrawer(), { wrapper: ActiveCharacterStoreProvider });
      await act(() => result.current.savePdfToDrawer());
      const pending = useDrawerStore.getState().pendingItem!;

      // Until the naming window is confirmed no drawer item holds them.
      closeTab();
      await screen.findByRole('alertdialog');
      fireEvent.click(screen.getByRole('button', { name: 'Common.cancel' }));

      await act(async () => {
         await useDrawerStore.getState().actions.addItem(pending.defaultName, pending.game, pending.type, pending.content, pending.parentFolderId, pending.presetId);
      });
      const [item] = await drawerDatabase.items.toArray();
      expect(item).toMatchObject({ type: 'PDF', name: 'Rules', content: { id: 'pdf-1', annotations: { 'ink-1': ink } } });

      closeTab();
      await waitFor(() => expect(isOpen()).toBe(false));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(((await getItem(item.id))?.content as PdfDocument).annotations).toEqual({ 'ink-1': ink });
   });

   it('closes quietly without annotations', async () => {
      act(() => getOrCreatePdfInstance('pdf-1').getState().actions.removeAnnotation('ink-1'));
      closeTab();
      await waitFor(() => expect(isOpen()).toBe(false));
      expect(screen.queryByRole('alertdialog')).toBeNull();
   });

   it.each([true, false])('judges one that is not loaded from its row (annotated: %s)', async (annotated) => {
      cleanup();
      disposePdfInstance('pdf-1');
      await patchPdf('pdf-1', { annotations: annotated ? { 'ink-1': ink } : {} });
      await act(() => manager().actions.requestCloseTab('pdf-1'));
      expect(manager().pendingCloseTabId).toBe(annotated ? 'pdf-1' : null);
      expect(isOpen()).toBe(annotated);
   });
});
