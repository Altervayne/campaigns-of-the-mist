// @vitest-environment jsdom

// -- Library Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { toast, app } = vi.hoisted(() => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(() => 'loading'), dismiss: vi.fn() }),
   app: { version: '2.5.0', unknownType: '' },
}));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('@/lib/config', () => ({ get APP_VERSION() { return app.version; } }));
vi.mock('@/lib/utils/importCompatibility', async (original) => {
   const actual = await original<typeof import('@/lib/utils/importCompatibility')>();
   const assertCompatibleFile: typeof actual.assertCompatibleFile = (file, hasMaps) => {
      if (app.unknownType && JSON.stringify(file.content).includes(`"type":"${app.unknownType}"`)) {
         throw new actual.IncompatibleFileError('unknown-type', { sourceType: file.fileType as string, sourceVersion: file.version as string });
      }
      actual.assertCompatibleFile(file, hasMaps);
   };
   return { ...actual, assertCompatibleFile };
});

// -- Local Imports --
import { createCreateItemCommand, createDrawerCommandEngine, drawerCommandEngine } from '@/lib/drawer/drawerCommandEngine';
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useTagsStore } from '@/lib/stores/tagsStore';
import { assignTag, createTag } from '@/lib/tags/tagRepository';
import { disposeDemoDrawer, installDemoDrawer } from '@/lib/tutorial/demo/demoDrawerBackend';
import { envelope, installRealBlobs, oddFile } from './keptFileFixtures';
import { openKeptFile } from './openKeptFile';
import { BOARD, CARD, child, DRAWER, everything, FOLDER, HERO, keep, NOTE, tag } from './openKeptFileFixtures';
import { toKeptFile } from './readDrawerFile';

/* Opening a kept file once the app can read it, and what it leaves behind. */

const t = ((key: string) => key) as never;
const actions = () => useDrawerStore.getState().actions;
const said = (name: string) => `Notifications.drawer.${name}`;

const newer = (fileType: string, content: object, rest: object = {}) => envelope({ fileType, content, version: '2.6.0', ...rest });
const update = () => { app.version = '2.6.0'; };
const open = (id: string) => openKeptFile(id, t);

beforeAll(() => { installRealBlobs(); });
afterAll(() => vi.unstubAllGlobals());
beforeEach(async () => {
   vi.clearAllMocks();
   vi.spyOn(console, 'error').mockImplementation(() => {});
   Object.assign(app, { version: '2.5.0', unknownType: '' });
   drawerCommandEngine.clear();
   await Promise.all(db.tables.map((table) => table.clear()));
});
afterEach(() => vi.restoreAllMocks());

describe('a file this version can read by now', () => {
   it.each([
      ['FULL_CHARACTER_SHEET', HERO], ['FULL_BOARD', BOARD], ['NOTE', NOTE], ['CHARACTER_CARD', CARD],
      ['STATUS_TRACKER', { id: 's', name: 'Hurt', trackerType: 'STATUS' }],
   ])('makes the item itself a %s', async (type, content) => {
      const kept = await keep(newer(type, content, { game: 'LEGENDS' }));
      const before = await everything();
      update();
      await open(kept.id);

      expect(toast.loading).toHaveBeenCalledWith(said('keptFileOpening'));
      expect(toast.success).toHaveBeenCalledExactlyOnceWith(said('keptFileOpened'), { id: 'loading' });
      const stored = (await db.items.get(kept.id))!;
      const { name, parentFolderId, order, createdAt } = kept;
      expect(stored).toMatchObject({ type, game: 'LEGENDS', name, parentFolderId, order, createdAt });
      expect(stored.content).not.toHaveProperty('payloadHash');
      const after = await everything();
      expect(after.items.filter(({ id }) => id !== kept.id)).toEqual(before.items.filter(({ id }) => id !== kept.id));
      expect({ ...after, items: 0 }).toEqual({ ...before, items: 0 });
      expect(useDrawerStore.getState().currentFolderView).not.toBeNull();
   });

   it('keeps its tags and adds those of the file once', async () => {
      const file = newer('NOTE', NOTE, {
         tags: { definitions: { a: tag('Mine'), b: tag('Theirs') }, assignments: ['a', 'b'].map((tagId) => ({ entityType: 'drawerItem', entityId: 'old', tagId })) },
      });
      const kept = await keep(file);
      const mine = await createTag({ name: 'Mine', icon: 'tag' });
      const own = await createTag({ name: 'Own', icon: 'tag' });
      for (const { id } of [mine, own]) await assignTag('drawerItem', kept.id, id);
      update();
      await open(kept.id);

      const names = new Map((await db.tags.toArray()).map(({ id, name }) => [id, name]));
      const assigned = await db.tagAssignments.toArray();
      expect(assigned.map(({ tagId, entityId }) => [names.get(tagId), entityId]).sort()).toEqual([['Mine', kept.id], ['Own', kept.id], ['Theirs', kept.id]]);
      expect(useTagsStore.getState().actions.getEntityTagIds('drawerItem', kept.id)).toHaveLength(3);
   });

   it.each([['FOLDER', FOLDER, 'From file'], ['FULL_DRAWER', DRAWER, 'My name']])('puts a folder in the place of a %s', async (type, content, name) => {
      const tags = { definitions: { a: tag('Theirs') }, assignments: [{ entityType: 'drawerItem', entityId: 'i2', tagId: 'a' }] };
      const kept = await keep(newer(type, content, { tags }));
      await assignTag('drawerItem', kept.id, (await createTag({ name: 'Own', icon: 'tag' })).id);
      update();
      await open(kept.id);

      expect(toast.success).toHaveBeenCalledExactlyOnceWith(said('keptFileOpenedAsFolder'), { id: 'loading' });
      expect(await db.items.get(kept.id)).toBeUndefined();
      const folder = (await db.folders.toArray()).find((row) => row.name === name)!;
      expect(folder.parentFolderId).toBe(kept.parentFolderId);
      const card = (await db.items.toArray()).find((row) => row.name === 'i2')!;
      expect((await db.items.where('parentFolderId').equals(folder.id).toArray()).map((row) => row.name)).toEqual(['i1']);
      expect((await db.tagAssignments.toArray()).map(({ entityId }) => entityId)).toEqual([card.id]);
      const siblings = await db.items.where('parentFolderId').equals(kept.parentFolderId).sortBy('order');
      expect(siblings.map((row) => [row.name, row.order])).toEqual([['Before', 0], ['After', 1]]);
      expect(await db.keptFiles.count()).toBe(1);
   });

   it('opens a folder once the item type in it is known, and names what is left out', async () => {
      app.unknownType = 'NOTE';
      const lost = child('Lost', 'KEPT_FILE', { sourceType: 'WORLD', sourceVersion: '9.0.0', payloadHash: 'a'.repeat(64), byteSize: 1, fileName: 'l.cotm' });
      const kept = await keep(envelope({ fileType: 'FOLDER', content: { ...FOLDER, items: [...FOLDER.items, lost] }, version: '2.5.0' }));
      await open(kept.id);
      expect(toast).toHaveBeenLastCalledWith(said('keptFileNotOpened'), { id: 'loading' });
      expect(await db.items.get(kept.id)).toEqual(kept);

      app.unknownType = '';
      await open(kept.id);
      expect(toast.success.mock.calls[0][0]).toContain(said('leftOut'));
      expect((await db.items.toArray()).map(({ name }) => name).sort()).toEqual(['After', 'Before', 'i1', 'i2']);
   });

   it('imports once when opened twice at the same time', async () => {
      const kept = await keep(newer('NOTE', NOTE));
      update();
      const add = vi.fn();
      db.items.hook('creating', add);
      await Promise.all([open(kept.id), open(kept.id)]);
      db.items.hook('creating').unsubscribe(add);
      expect(add).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledTimes(1);
      await open(kept.id);
      expect(await db.items.count()).toBe(3);
   });

   it('leaves it to the tab already opening it', async () => {
      const kept = await keep(newer('NOTE', NOTE));
      const before = await everything();
      update();
      const request = vi.fn(async (_name: string, _options: object, work: (lock: null) => unknown) => work(null));
      Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true });
      await open(kept.id);
      delete (navigator as { locks?: unknown }).locks;
      expect(request).toHaveBeenCalledExactlyOnceWith(`kept-file:${kept.id}`, { ifAvailable: true }, expect.any(Function));
      expect(await everything()).toEqual(before);
   });
});

it('does not open what is still unreadable, whatever its item says', async () => {
   const kept = await keep(oddFile());
   await db.items.update(kept.id, { content: { ...(kept.content as object), sourceType: 'NOTE', sourceVersion: '2.0.0' } as never });
   await open(kept.id);
   expect(toast).toHaveBeenLastCalledWith(said('keptFileNotOpened'), { id: 'loading' });
   expect((await db.items.get(kept.id))!.type).toBe('KEPT_FILE');
});

it('does nothing in the Drawer of a lesson', async () => {
   const kept = await keep(newer('NOTE', NOTE));
   const before = await everything();
   update();
   installDemoDrawer({ folders: [], items: [{ ...kept }] }, createDrawerCommandEngine());
   await open(kept.id);
   disposeDemoDrawer();
   expect(toast.loading).not.toHaveBeenCalled();
   expect(await everything()).toEqual(before);
});

describe('the undo history', () => {
   it('is emptied, so nothing older can reach the item', async () => {
      const kept = await keep(newer('NOTE', NOTE));
      await actions().moveItem(kept.id, undefined);
      await actions().undoDrawer();
      expect([drawerCommandEngine.canUndo(), drawerCommandEngine.canRedo()]).toEqual([true, true]);
      update();
      await open(kept.id);
      expect(useDrawerStore.getState()).toMatchObject({ canUndo: false, canRedo: false });
      const after = await everything();
      for (let step = 0; step < 6; step += 1) await actions().undoDrawer();
      await actions().redoDrawer();
      expect(await everything()).toEqual(after);
   });

   it('of another tab does not delete the item it kept, once opened', async () => {
      const file = newer('NOTE', NOTE);
      const { content, file: bytes } = await toKeptFile(file, { sourceType: 'NOTE', sourceVersion: '2.6.0' });
      const command = createCreateItemCommand({ name: 'Kept', game: 'NEUTRAL', type: 'KEPT_FILE', content, parentFolderId: null, keptFiles: [bytes] });
      await command.do();
      update();
      await open(command.getCreatedItemId()!);
      const after = await everything();
      await command.undo();
      await expect(command.do()).rejects.toThrow();
      expect(await everything()).toEqual(after);
   });
});
