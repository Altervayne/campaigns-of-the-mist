// -- Testing Imports --
import { expect } from 'vitest';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { bytesOf } from './keptFileFixtures';
import { readDrawerFile, toKeptFile } from './readDrawerFile';

// -- Type Imports --
import type { Table } from 'dexie';
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';

/* What the tests of opening a kept file share: files of every kind, filing one, and storage that fails. Only tests import it. */

export const CARD = { id: 'c', title: 'Card', cardType: 'CHARACTER_CARD', details: { game: 'LEGENDS' } };
export const NOTE = { id: 'n', title: 'Note', body: 'text' };
export const BOARD = { id: 'b', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, items: [] };
export const HERO = { id: 'h', name: 'Hero', game: 'LEGENDS', cards: [CARD], trackers: { statuses: [], storyTags: [], storyThemes: [] } };
export const child = (id: string, type: string, content: object) => ({ id, name: id, game: 'NEUTRAL', type, content });
export const FOLDER = { id: 'f', name: 'From file', items: [child('i1', 'NOTE', NOTE)], folders: [{ id: 'g', name: 'Inner', folders: [], items: [child('i2', 'CHARACTER_CARD', CARD)] }] };
export const DRAWER = { rootItems: FOLDER.items, folders: FOLDER.folders };
const node = (id: string, parentMapId: string | null) => ({ id, name: id, parentMapId, order: 0, imageAssetHash: null, dims: null, viewport: null, createdAt: 1, updatedAt: 1 });
export const MAP = {
   rootId: 'm1', name: 'Atlas', maps: [node('m1', null), node('m2', 'm1')], regions: [],
   pins: [{ id: 'p1', mapId: 'm2', kind: 'poi', name: 'Gate', x: 0, y: 0, createdAt: 1, updatedAt: 1 }],
};
export const tag = (name: string) => ({ name, icon: 'tag', imageAssetHash: null, description: '', color: null, display: 'full' });

/** Every row of every table. A file kept as is reads as its bytes. */
export const everything = async (): Promise<Record<string, { id: string }[]>> => Object.fromEntries(await Promise.all(db.tables.map(async (table: Table) => {
   const rows = await table.toArray();
   return [table.name, await Promise.all(rows.map(async (row) => (row.blob ? { ...row, blob: await bytesOf(row.blob) } : row)))];
})));

/** Files `file` the way a version that cannot read it does, with an item before and after it in a folder. */
export async function keep(file: File, name = 'My name'): Promise<DrawerItemRecord> {
   const { actions } = useDrawerStore.getState();
   const folderId = await actions.addFolder('Place');
   await actions.addItem('Before', 'NEUTRAL', 'NOTE', { ...NOTE, id: 'x' } as never, folderId);
   const read = await readDrawerFile(file);
   if (!('keptSource' in read)) throw new Error('This version reads the file.');
   const id = await actions.addKeptFile(await toKeptFile(file, read.keptSource), folderId);
   await actions.addItem('After', 'NEUTRAL', 'NOTE', { ...NOTE, id: 'y' } as never, folderId);
   await actions.renameItem(id, name);
   return (await db.items.get(id))!;
}

/** Makes one write of `table` fail, on the first row `matches` picks, while `work` runs. */
export async function withFailure(table: Table, event: 'creating' | 'updating' | 'deleting', matches: (key: unknown) => boolean, work: () => Promise<void>): Promise<void> {
   let hasFailed = false;
   const fail = (...args: unknown[]) => {
      if (hasFailed || !matches(args[event === 'updating' ? 1 : 0])) return;
      hasFailed = true;
      throw new Error('disk full');
   };
   table.hook(event as 'creating', fail);
   try {
      await work();
   } finally {
      table.hook(event as 'creating').unsubscribe(fail);
   }
   expect(hasFailed).toBe(true);
}
