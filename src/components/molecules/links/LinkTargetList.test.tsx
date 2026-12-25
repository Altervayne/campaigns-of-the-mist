// @vitest-environment jsdom

// -- Testing Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string, values?: object) => (values ? `${key} ${JSON.stringify(values)}` : key) }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));

// -- Local Imports --
import { LinkTargetList } from './LinkTargetList';
import { hasItemFeature } from '@/features/itemFeature';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createItem } from '@/lib/drawer/drawerRepository';
import { createPoi } from '@/lib/maps/mapPinRepository';
import { createRegionWithChild, updateRegion } from '@/lib/maps/mapRegionRepository';
import { putMapNode } from '@/lib/maps/mapRepository';

/* The rows a link can point at, in order, and what picking one hands back. */

const hasMaps = hasItemFeature('MAP');
const GROUPS = 'NoteView.linkPicker.groups';
const STEP = 'NoteView.linkPicker';
const root = (id: string, name: string, order: number) =>
   ({ id, parentMapId: null, name, imageAssetHash: null, dims: null, viewport: null, order, createdAt: 1, updatedAt: 1 });
const file = (name: string, type: 'NOTE' | 'PDF' | 'MAP', content: object) =>
   createItem({ name, game: 'NEUTRAL', type, content: content as never, parentFolderId: null });

const onPick = vi.fn();
async function open(lastItem = 'Rules') {
   render(<LinkTargetList onPick={onPick} sections={[{ level: 1, text: 'Overview', slug: 'overview', from: 0, to: 0 }]} />);
   if (hasMaps) await screen.findByText('Atlas');
   await screen.findByText(lastItem);
}
const search = (text: string) => fireEvent.change(screen.getByPlaceholderText(`${STEP}.placeholder`), { target: { value: text } });
const headings = () => [...document.querySelectorAll('[cmdk-group-heading]')].map((heading) => heading.textContent);
const rows = () => [...document.querySelectorAll('[cmdk-item]')].map((row) => row.textContent);

beforeAll(() => {
   vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
   Element.prototype.scrollIntoView = () => {};
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(async () => {
   vi.clearAllMocks();
   await Promise.all([drawerDatabase.items, drawerDatabase.maps, drawerDatabase.mapPins, drawerDatabase.mapRegions].map((table) => table.clear()));
   await putMapNode(root('m1', 'Atlas', 1));
   await putMapNode(root('m2', ' ', 2));
   await file('Session', 'NOTE', { id: 'n1', title: 'Session', body: '' });
   await file('Rules', 'PDF', { id: 'p1', title: 'Rules', assetHash: null, coverAssetHash: null, pageCount: 9 });
});
afterEach(cleanup);

describe('the list', () => {
   it('ends with the maps, in a version that has them', async () => {
      await open();
      expect(headings()).toEqual(['thisNote', 'notes', 'pdfs', ...(hasMaps ? ['maps'] : [])].map((group) => `${GROUPS}.${group}`));
      expect(rows()).toEqual(['Overview', 'Session', 'Rules', ...(hasMaps ? ['Atlas', 'Tabs.untitled'] : [])]);
   });

   it('narrows every group by each word, and says when nothing is left', async () => {
      await putMapNode(root('m3', 'Atlas of the North', 3));
      await open();
      search('north atl');
      expect(rows()).toEqual(hasMaps ? ['Atlas of the North'] : []);
      expect(screen.queryByText(`${STEP}.empty`) === null).toBe(hasMaps);
      search('rul');
      expect(rows()).toEqual(['Rules']);
      expect(screen.queryByText(`${STEP}.empty`)).toBeNull();
      search('zzz');
      expect(rows()).toEqual([]);
      expect(screen.getByText(`${STEP}.empty`)).toBeTruthy();
   });

   it('shows at most 40 items and 20 maps', async () => {
      for (let index = 0; index < 25; index++) await putMapNode(root(`x${index}`, `Extra ${index}`, 10 + index));
      for (let index = 0; index < 45; index++) await file(`Extra ${index}`, 'NOTE', { id: `x${index}`, title: '', body: '' });
      await open('Extra 44');
      search('extra');
      const count = (group: string) => screen.queryByText(`${GROUPS}.${group}`)?.parentElement?.querySelectorAll('[cmdk-item]').length ?? 0;
      expect([count('notes'), count('maps')]).toEqual([40, hasMaps ? 20 : 0]);
   });
});

describe('picking a pdf', () => {
   beforeEach(async () => {
      await open();
      search('rul');
      fireEvent.click(screen.getByText('Rules'));
      await screen.findByText(`${STEP}.pdfPage.wholeDocument`);
   });
   const page = () => screen.getByPlaceholderText<HTMLInputElement>(`${STEP}.pdfPage.pagePlaceholder`);

   it('links the whole document, or one page of it', () => {
      fireEvent.click(screen.getByText(`${STEP}.pdfPage.wholeDocument`));
      expect(onPick).toHaveBeenLastCalledWith({ kind: 'entity', entity: 'pdf', id: 'p1' }, 'Rules');
      fireEvent.click(screen.getByText(`${STEP}.pdfPage.linkToPage`));
      expect(onPick).toHaveBeenLastCalledWith({ kind: 'entity', entity: 'pdf', id: 'p1' }, 'Rules');

      fireEvent.change(page(), { target: { value: '3' } });
      fireEvent.keyDown(page(), { key: 'Enter' });
      expect(onPick).toHaveBeenLastCalledWith({ kind: 'entity', entity: 'pdf', id: 'p1', page: 3 }, 'Rules · p.3');
   });

   it('keeps the page within the document', () => {
      expect(screen.getByText(`${STEP}.pdfPage.ofCount {"count":9}`)).toBeTruthy();
      fireEvent.change(page(), { target: { value: '40x' } });
      expect(page().value).toBe('9');
      fireEvent.click(screen.getByLabelText(`${STEP}.pdfPage.increment`));
      expect(page().value).toBe('9');
      fireEvent.click(screen.getByLabelText(`${STEP}.pdfPage.decrement`));
      expect(page().value).toBe('8');
   });

   it('goes back to the same search', () => {
      fireEvent.click(screen.getByText('Rules'));
      expect(rows()).toEqual(['Rules']);
      expect(onPick).not.toHaveBeenCalled();
   });
});

describe.runIf(hasMaps)('picking a map', () => {
   let childId: string;
   let poiId: string;
   beforeEach(async () => {
      const { region, child } = await createRegionWithChild('m1', { kind: 'rect' }, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 });
      await updateRegion(region.id, { label: 'Harbour' });
      childId = child.id;
      poiId = (await createPoi({ mapId: 'm1', x: 0, y: 0, name: 'Gate' })).id;
      await open();
      search('atl');
      fireEvent.click(screen.getByText('Atlas'));
      await screen.findByText('Gate');
   });

   it('links the map or a place on it', () => {
      fireEvent.click(screen.getByText(`${STEP}.mapStep.linkToMap`));
      expect(onPick).toHaveBeenLastCalledWith({ kind: 'entity', entity: 'map', id: 'm1' }, 'Atlas');
      fireEvent.click(screen.getByText('Gate'));
      expect(onPick).toHaveBeenLastCalledWith({ kind: 'entity', entity: 'map', id: 'm1', pin: poiId }, 'Gate');
   });

   it('walks into an area and back out to the same search', async () => {
      fireEvent.click(screen.getByText('Harbour'));
      await screen.findByText(`${STEP}.mapStep.empty`);
      fireEvent.click(screen.getByText(`${STEP}.mapStep.linkToArea`));
      expect(onPick).toHaveBeenLastCalledWith({ kind: 'entity', entity: 'map', id: childId }, 'Harbour');

      fireEvent.click(screen.getByText('Harbour'));
      await screen.findByText('Gate');
      fireEvent.click(screen.getByText('Atlas'));
      await waitFor(() => expect(rows()).toEqual(['Atlas']));
   });
});
