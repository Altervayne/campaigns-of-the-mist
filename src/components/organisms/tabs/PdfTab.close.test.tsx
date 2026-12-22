// @vitest-environment jsdom

// -- Library Imports --
import { DndContext } from '@dnd-kit/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

/*
 * Closing a pdf drops its instance, and with it any annotation that is not stored. The close saves first and
 * asks only when that fails. Runs over the real tab manager, pdf registry and tables.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/pdf/pdfAssetRepository', () => ({ getPdfBlob: vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(4) })) }));
vi.mock('@/lib/pdf/pdfjsLoader', () => ({
   loadPdfjs: vi.fn(async () => ({ getDocument: () => ({ promise: Promise.resolve({ numPages: 4 }), destroy: async () => {} }) })),
}));

// -- Local Imports --
import { PdfTab } from './PdfTab';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { getItem } from '@/lib/drawer/drawerRepository';
import { getPdf, importPdf } from '@/lib/pdf/pdfRepository';
import { disposePdfInstance, getOrCreatePdfInstance, peekPdfInstance } from '@/lib/pdf/pdfStoreRegistry';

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
