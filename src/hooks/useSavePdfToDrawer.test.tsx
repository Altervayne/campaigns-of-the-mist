// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

const { toast } = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// -- Local Imports --
import { useSavePdfToDrawer } from './useSavePdfToDrawer';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { getPdf, importPdf } from '@/lib/pdf/pdfRepository';
import { disposePdfInstance, getOrCreatePdfInstance, peekPdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';
import { useDrawerStore } from '@/lib/stores/drawerStore';

// -- Type Imports --
import type { PdfDocument } from '@/lib/types/pdf';
import type { PdfInk } from '@/lib/types/pdfAnnotation';

/* Saving a pdf updates the drawer item it is linked to, or links it to a new one. It keeps its identity either way. */

// Without bytes the reader loads as a placeholder.
const pdf: PdfDocument = { id: 'p1', title: 'Rules', assetHash: null, coverAssetHash: null, pageCount: 4 };
const ink: PdfInk = { id: 'ink-1', kind: 'ink', page: 1, color: '#ff0000', createdAt: 1, points: [0.1, 0.1], width: 0.01 };

/** Opens the pdf linked to `itemId`, saves it, and returns what the naming window was given with the link at that time. */
async function save(itemId: string | null) {
   await importPdf(pdf, itemId);
   await useTabManagerStore.getState().actions.openPdfTab('p1');
   act(() => getOrCreatePdfInstance('p1').getState().actions.addAnnotation(ink));

   const linkedTo: (string | null | undefined)[] = [];
   const stop = useDrawerStore.subscribe((state, prior) => {
      if (state.pendingItem !== prior.pendingItem) linkedTo.push(peekPdfInstance('p1')?.getState().drawerItemId);
   });
   const { result } = renderHook(() => useSavePdfToDrawer());
   await act(() => result.current.savePdfToDrawer());
   stop();
   return { pending: useDrawerStore.getState().pendingItem, linkedTo };
}

beforeEach(async () => {
   vi.clearAllMocks();
   await Promise.all([drawerDatabase.pdfDocs.clear(), drawerDatabase.items.clear()]);
   useDrawerStore.setState({ pendingItem: null, currentFolderId: 'folder-1' });
   useAppGeneralStateStore.setState({ isDrawerOpen: false });
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});
afterEach(() => {
   cleanup();
   disposePdfInstance('p1');
   useDrawerStore.setState({ pendingItem: null, currentFolderId: null });
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});

it('writes a linked pdf to its drawer item', async () => {
   await drawerDatabase.items.put({
      id: 'item-1', parentFolderId: DRAWER_ROOT_PARENT_ID, order: 0, game: 'NEUTRAL', type: 'PDF', name: 'Rules', createdAt: 0, updatedAt: 0, content: pdf,
   });
   const { pending } = await save('item-1');

   expect(pending).toBeNull();
   expect((await drawerDatabase.items.toArray()).map(({ id, content }) => ({ id, content }))).toEqual([
      { id: 'item-1', content: expect.objectContaining({ id: 'p1', annotations: { 'ink-1': ink } }) },
   ]);
   expect(toast.success).toHaveBeenCalledWith('Notifications.pdf.saved Drawer Root');
});

it.each([['never saved', null], ['whose drawer item is gone', 'gone']])('links a pdf %s to a new item, then opens the naming window', async (_label, itemId) => {
   const { pending, linkedTo } = await save(itemId);

   expect(pending).toMatchObject({
      game: 'NEUTRAL', type: 'PDF', defaultName: 'Rules', parentFolderId: 'folder-1', content: { id: 'p1', annotations: { 'ink-1': ink } },
   });
   expect(pending?.presetId).not.toBe(itemId);
   expect(linkedTo).toEqual([pending?.presetId]);
   expect((await getPdf('p1'))?.drawerItemId).toBe(pending?.presetId);
   expect(useAppGeneralStateStore.getState().isDrawerOpen).toBe(true);
   expect(toast.mock.calls).toEqual(itemId ? [['Notifications.pdf.linkedItemMissing']] : []);
});
