// @vitest-environment jsdom

// -- Library Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { toast, app } = vi.hoisted(() => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(() => 'loading'), dismiss: vi.fn() }),
   app: { version: '2.5.0' },
}));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('@/lib/config', () => ({ get APP_VERSION() { return app.version; } }));

// -- Local Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { FEATURE_DRAWER } from '@/features/drawer';
import { drawerCommandEngine } from '@/lib/drawer/drawerCommandEngine';
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { envelope, installRealBlobs } from './keptFileFixtures';
import { openKeptFile } from './openKeptFile';
import { child, everything, FOLDER, keep, MAP, NOTE, tag, withFailure } from './openKeptFileFixtures';

// -- Type Imports --
import type { Table } from 'dexie';

/* Opening a kept file that fails, at each step: the item and its file stay as they were, and nothing else is left. */

const hasMaps = hasItemFeature('MAP');
const t = ((key: string) => key) as never;
const said = (name: string) => `Notifications.drawer.${name}`;
const newer = (fileType: string, content: object, rest: object = {}) => envelope({ fileType, content, version: '2.6.0', ...rest });
const update = () => { app.version = '2.6.0'; };
const open = (id: string) => openKeptFile(id, t);
const always = () => true;

beforeAll(() => { installRealBlobs(); });
afterAll(() => vi.unstubAllGlobals());
beforeEach(async () => {
   vi.clearAllMocks();
   vi.spyOn(console, 'error').mockImplementation(() => {});
   app.version = '2.5.0';
   drawerCommandEngine.clear();
   await Promise.all(db.tables.map((table) => table.clear()));
});
afterEach(() => vi.restoreAllMocks());

describe('a failure', () => {
   const mapFile = () => newer('FULL_MAP', MAP, { tags: { definitions: { a: tag('Theirs') }, assignments: [{ entityType: 'mapLocation', entityId: 'p1', tagId: 'a' }] } });
   const image = { ['a'.repeat(64)]: { mimeType: 'image/webp', width: 1, height: 1, base64: btoa('image') } };
   const isKept = (key: unknown) => key === keptId;
   let keptId = '';

   it.each([
      ['the item', () => newer('NOTE', NOTE), () => db.items, 'creating', always],
      ['the last write of an item', () => newer('NOTE', NOTE), () => db.items, 'updating', isKept],
      ['an image', () => newer('NOTE', NOTE, { assets: image }), () => db.assets, 'creating', always],
      ['a folder', () => newer('FOLDER', FOLDER), () => db.folders, 'creating', always],
      ['the last write of a folder', () => newer('FOLDER', FOLDER), () => db.items, 'deleting', isKept],
      ...(hasMaps ? [
         ['a map', () => mapFile(), () => db.maps, 'creating', always],
         ['a place on a map', () => mapFile(), () => db.mapPins, 'creating', always],
         ['the item of a map', () => mapFile(), () => db.items, 'creating', always],
         ['the last write of a map', () => mapFile(), () => db.items, 'updating', isKept],
      ] as const : []),
   ] as const)('to store %s changes nothing', async (_label, file, table, event, matches) => {
      const kept = await keep(file());
      keptId = kept.id;
      const before = await everything();
      const canUndo = drawerCommandEngine.canUndo();
      update();
      await withFailure(table() as unknown as Table, event, matches, () => open(kept.id));

      expect(toast.error).toHaveBeenCalledExactlyOnceWith(said('keptFileOpenFailed'), { id: 'loading' });
      expect(toast.success).not.toHaveBeenCalled();
      expect(await everything()).toEqual(before);
      expect(drawerCommandEngine.canUndo()).toBe(canUndo);

      await open(kept.id);
      expect(toast.success).toHaveBeenCalledTimes(1);
   });

   it.each([
      ['an item that cannot be read', () => newer('ROLL_TABLE', { id: 'r', title: 'Table' })],
      ['a folder holding one', () => newer('FOLDER', { ...FOLDER, items: [child('r', 'ROLL_TABLE', { id: 'r', title: 'Table' })] })],
      ...(hasMaps ? [['a map with parts missing', () => mapFile()]] as const : []),
   ] as const)('of the check on %s changes nothing', async (_label, file) => {
      const kept = await keep(file());
      const before = await everything();
      update();
      if (hasMaps) vi.spyOn(FEATURE_DRAWER as Required<typeof FEATURE_DRAWER>, 'hasWholeMap').mockResolvedValue(false);
      await open(kept.id);
      expect(toast.error).toHaveBeenCalledExactlyOnceWith(said('keptFileOpenFailed'), { id: 'loading' });
      expect(await everything()).toEqual(before);
   });

   it('says nothing of an item deleted while its file was read, and leaves nothing of the file', async () => {
      const kept = await keep(newer('NOTE', NOTE));
      update();
      const deleteWhenImported = () => void db.items.delete(kept.id);
      db.items.hook('creating', deleteWhenImported);
      await open(kept.id);
      db.items.hook('creating').unsubscribe(deleteWhenImported);
      expect(toast.dismiss).toHaveBeenCalledExactlyOnceWith('loading');
      expect(toast.error).not.toHaveBeenCalled();
      expect((await db.items.toArray()).map(({ name }) => name).sort()).toEqual(['After', 'Before']);
   });

   it('reports a missing file and a damaged one, and touches neither item', async () => {
      const kept = await keep(newer('NOTE', NOTE));
      update();
      await db.keptFiles.put({ ...(await db.keptFiles.toArray())[0], blob: envelope({ fileType: 'NOTE', content: { ...NOTE, body: 'changed' } }) });
      await open(kept.id);
      expect(toast).toHaveBeenLastCalledWith(said('keptFileDamaged'), { id: 'loading' });
      await db.keptFiles.clear();
      await open(kept.id);
      expect(toast).toHaveBeenLastCalledWith(said('keptFileMissing'));
      expect(await db.items.get(kept.id)).toEqual(kept);
      expect(await db.items.count()).toBe(3);
   });
});
