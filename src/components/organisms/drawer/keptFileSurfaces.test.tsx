// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DndContext } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { openKeptFile } = vi.hoisted(() => ({ openKeptFile: vi.fn() }));
vi.mock('@/lib/keptFiles/keptFileActions', () => ({ openKeptFile, downloadKeptFile: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));

// -- Component Imports --
import MobileDrawerItem from '@/components/mobile/drawer/MobileDrawerItem';
import MobileDrawerSearchResults from '@/components/mobile/drawer/MobileDrawerSearchResults';
import { DrawerCompactItemEntry } from '@/components/molecules/drawer/DrawerCompactItemEntry';
import { DrawerItemEntry } from '@/components/molecules/drawer/DrawerItemEntry';
import { DrawerSearchResultCard } from '@/components/molecules/drawer/DrawerSearchResultCard';
import { DrawerSearchResultEntry } from '@/components/molecules/drawer/DrawerSearchResultEntry';
import { DrawerItemPreview } from './DrawerItemPreview';
import { TooltipProvider } from '@/components/ui/tooltip';

// -- Utils Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { DrawerItemSummary } from '@/lib/drawer/drawerRepository';
import type { DrawerItem } from '@/lib/types/drawer';

/* A file kept as is on every surface that shows drawer items: it says what it is, and opens on click and Enter. */

const ITEM = {
   id: 'k', name: 'World', parentFolderId: 'root', order: 0, game: 'NEUTRAL', type: 'KEPT_FILE', createdAt: 1, updatedAt: 1,
   content: { sourceType: 'WORLD', sourceVersion: '9.0.0', payloadHash: 'h', byteSize: 3, fileName: 'World.cotm' },
} as unknown as DrawerItemRecord & DrawerItem;
const { content: _content, ...SUMMARY_FIELDS } = ITEM;
const SUMMARY = { ...SUMMARY_FIELDS, tagIds: [] } as unknown as DrawerItemSummary;
const nothing = () => {};
const rowProps = { item: ITEM, parentFolderId: null, onRename: nothing, onDelete: nothing, onMove: nothing };
const resultProps = { summary: SUMMARY, onJumpTo: nothing, onRename: nothing, onMove: nothing, onDelete: nothing };
const phoneProps = { item: ITEM, onLongPress: nothing, isLeftHanded: false };

const ROWS: [string, ReactNode][] = [
   ['a card in the Drawer', <DrawerItemEntry {...rowProps} />],
   ['a row in the Drawer', <DrawerCompactItemEntry {...rowProps} />],
   ['a found card', <DrawerSearchResultCard {...resultProps} />],
   ['a found row', <DrawerSearchResultEntry {...resultProps} />],
   ['a card on the phone', <MobileDrawerItem {...phoneProps} isCompact={false} />],
   ['a row on the phone', <MobileDrawerItem {...phoneProps} isCompact />],
];
const SHOWN: [string, ReactNode][] = [
   ...ROWS,
   ['the preview while dragging', <DrawerItemPreview item={ITEM} />],
   ['a found row on the phone', <MobileDrawerSearchResults isSearching={false} results={[SUMMARY]} onOpenResultMenu={nothing} />],
];
const mount = (node: ReactNode) => render(
   <TooltipProvider><DndContext><SortableContext items={['k']}>{node}</SortableContext></DndContext></TooltipProvider>,
);

beforeAll(() => {
   vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
   vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: nothing, removeEventListener: nothing }));
   vi.stubGlobal('IntersectionObserver', class {
      private readonly notify: (entries: object[]) => void;
      constructor(notify: (entries: object[]) => void) { this.notify = notify; }
      observe(target: Element) { this.notify([{ isIntersecting: true, target }]); }
      unobserve() {}
      disconnect() {}
   });
});
beforeEach(async () => {
   openKeptFile.mockClear();
   await Promise.all(db.tables.map((table) => table.clear()));
   await db.items.put(ITEM);
   await db.keptFiles.put({ hash: 'h', blob: new Blob(['abc']), byteSize: 3, createdAt: 1 });
});
afterEach(cleanup);

describe.each(SHOWN)('%s', (_label, node) => {
   it('says the file is kept as is', async () => {
      mount(node);
      expect(await screen.findByText('Drawer.Types.keptAsIs')).toBeTruthy();
      expect(screen.getAllByText('World').length).toBeGreaterThan(0);
   });

   it('says when the file is missing', async () => {
      await db.keptFiles.clear();
      mount(node);
      expect(await screen.findByText('Drawer.Types.keptFileMissing')).toBeTruthy();
   });
});

describe.each(ROWS)('opening %s', (_label, node) => {
   it('takes a click or Enter, not Space, and not a press on its menu', async () => {
      const { container } = mount(node);
      const line = await waitFor(() => {
         const shown = screen.getByText('Drawer.Types.keptAsIs');
         // A found item takes presses once its content is loaded.
         expect(shown.closest('[role="button"]')).not.toBeNull();
         return shown;
      });
      fireEvent.click(line);
      expect(openKeptFile).toHaveBeenCalledTimes(1);
      fireEvent.keyDown(line.closest('[role="button"]')!, { key: 'Enter', code: 'Enter' });
      expect(openKeptFile).toHaveBeenCalledTimes(2);
      expect(openKeptFile).toHaveBeenLastCalledWith('k', expect.any(Function));

      fireEvent.click(container.querySelector('button')!);
      await waitFor(() => expect(openKeptFile).toHaveBeenCalledTimes(2));
      fireEvent.keyDown(line.closest('[role="button"]')!, { key: ' ', code: 'Space' });
      expect(openKeptFile).toHaveBeenCalledTimes(2);
   });
});
