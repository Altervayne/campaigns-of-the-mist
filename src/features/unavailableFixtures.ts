// -- Testing Imports --
import { vi } from 'vitest';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { DrawerItemSummary } from '@/lib/drawer/drawerRepository';
import type { DrawerItem, GeneralItemType } from '@/lib/types/drawer';

/* Rows one build or another cannot open, and the loader of the app over the list of a build. */

export const BUILDS = {
   full: () => import('./full'),
   web: () => import('./web'),
   core: () => import('./core'),
};
export type Build = keyof typeof BUILDS;

/** Points `@features` of the next imports at the list of `build`. The stored data stays. */
export async function selectBuild(build: Build): Promise<void> {
   vi.resetModules();
   // The tests resolve `@features` to the full list, so a mock of it also stands in for that list.
   vi.doUnmock('@features');
   vi.doUnmock('@features/ui');
   const { FEATURES } = await BUILDS[build]();
   vi.doMock('@features', () => ({ FEATURES }));
   const ui = { full: () => import('./ui/full'), web: () => import('./ui/web'), core: () => import('./ui/core') };
   const { FEATURE_UI } = await ui[build]();
   vi.doMock('@features/ui', () => ({ FEATURE_UI }));
}

export const row = (id: string, type: string, name: string, content: object) => ({
   id, name, parentFolderId: 'root', order: 0, game: 'NEUTRAL', type: type as GeneralItemType, createdAt: 1, updatedAt: 1, content,
}) as unknown as DrawerItemRecord & DrawerItem;

export const summaryOf = ({ content: _content, order: _order, ...fields }: DrawerItemRecord): DrawerItemSummary =>
   ({ ...fields, parentFolderId: null, cardTypeClass: null, tagIds: [] });

export const MAP_ROW = row('i-map', 'MAP', 'Atlas', { rootMapId: 'm1' });
export const PDF_ROW = row('i-pdf', 'PDF', 'Rules', { id: 'p1', title: 'Rules', assetHash: 'h', coverAssetHash: null, pageCount: 4 });
export const WORLD_ROW = row('i-world', 'WORLD', 'Later', { anything: 'at all' });
export const NOTE_ROW = row('i-note', 'NOTE', 'Session', { id: 'n1', title: 'Session', body: '' });

export const keptRow = (sourceType: string, sourceVersion: string | null) =>
   row('i-kept', 'KEPT_FILE', 'Kept', { sourceType, sourceVersion, payloadHash: 'h', byteSize: 3, fileName: 'Kept.cotm' });
