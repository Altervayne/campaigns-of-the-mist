// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { putMapNode } from '@/lib/maps/mapRepository';
import { createPoi } from '@/lib/maps/mapPinRepository';
import { importPdf } from '@/lib/pdf/pdfRepository';
import { disposePdfInstance, getOrCreatePdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { useMapStore } from '@/lib/stores/mapStore';
import { mapKind } from './mapKind';
import { pdfKind } from './pdfKind';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { PdfDocument } from '@/lib/types/pdf';

/* Whether closing a map or a pdf asks first. A failed check always asks. */

const ink = { id: 'ink-1', kind: 'ink' as const, page: 1, color: '#fff', createdAt: 1, points: [0.1, 0.1], width: 0.01 };
const pdf: PdfDocument = { id: 'p1', title: 'Rules', assetHash: 'hash', coverAssetHash: null, pageCount: 4, annotations: { 'ink-1': ink } };
const saveItem = (id: string, type: 'MAP' | 'PDF', content: object) =>
   drawerDatabase.items.put({ id, parentFolderId: 'root', order: 0, game: 'NEUTRAL', type, name: id, createdAt: 0, updatedAt: 0, content } as unknown as DrawerItemRecord);
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
   logged = vi.spyOn(console, 'error').mockImplementation(() => {});
   for (const table of drawerDatabase.tables) await table.clear();
   useMapStore.setState({ activeMapId: null, importing: false });
});
afterEach(() => {
   vi.restoreAllMocks();
   useMapStore.setState({ activeMapId: null, importing: false });
   disposePdfInstance('p1');
});

/** Fails the next check by breaking a read it makes. */
async function expectFailureAsks(check: () => Promise<boolean>) {
   const error = new Error('closed');
   for (const table of [drawerDatabase.items, drawerDatabase.pdfDocs]) {
      vi.spyOn(table, 'where').mockImplementation(() => { throw error; });
      vi.spyOn(table, 'get').mockImplementation(() => { throw error; });
   }
   expect(await check()).toBe(true);
   expect(logged).toHaveBeenCalledExactlyOnceWith('Checking a tab for unsaved work failed:', error);
}

describe('closing a map', () => {
   const check = () => mapKind.isDirty('m1');

   beforeEach(async () => {
      await putMapNode({ id: 'm1', name: 'Atlas', parentMapId: null, order: 0, imageAssetHash: null, dims: null, viewport: null, createdAt: 1, updatedAt: 1 });
   });

   it('never asks for one in the drawer', async () => {
      await createPoi({ mapId: 'm1', x: 1, y: 1, name: 'Pier' });
      await saveItem('i-map', 'MAP', { rootMapId: 'm1' });
      useMapStore.setState({ activeMapId: 'm1', importing: true });
      expect(await check()).toBe(false);
   });

   it('asks for one outside the drawer that has content', async () => {
      expect(await check()).toBe(false);
      await createPoi({ mapId: 'm1', x: 1, y: 1, name: 'Pier' });
      expect(await check()).toBe(true);
   });

   it('asks for an empty one only while its own image is importing', async () => {
      useMapStore.setState({ activeMapId: 'other', importing: true });
      expect(await check()).toBe(false);
      useMapStore.setState({ activeMapId: 'm1', importing: true });
      expect(await check()).toBe(true);
   });

   it('asks when the check fails', () => expectFailureAsks(check));
});

describe('closing a pdf', () => {
   const check = () => pdfKind.isDirty('p1');

   it('asks only when no drawer item holds its annotations', async () => {
      expect(await check()).toBe(false);
      await importPdf({ ...pdf, annotations: {} }, null);
      expect(await check()).toBe(false);
      await importPdf(pdf, null);
      expect(await check()).toBe(true);
      await importPdf(pdf, 'i-pdf');
      expect(await check()).toBe(true);
      await saveItem('i-pdf', 'PDF', pdf);
      expect(await check()).toBe(false);
   });

   it('saves a loaded one before it reads the row', async () => {
      await importPdf({ ...pdf, annotations: {} }, null);
      const flush = vi.fn(async () => { await importPdf(pdf, null); return true; });
      const store = getOrCreatePdfInstance('p1');
      store.setState({ actions: { ...store.getState().actions, flush } });
      expect(await check()).toBe(true);
      expect(flush).toHaveBeenCalledTimes(1);
   });

   it('asks when that save fails, whatever is stored', async () => {
      const store = getOrCreatePdfInstance('p1');
      store.setState({ actions: { ...store.getState().actions, flush: async () => false } });
      expect(await check()).toBe(true);
      expect(logged).not.toHaveBeenCalled();
   });

   it('asks when the check fails', () => expectFailureAsks(check));
});
