// -- Library Imports --
import { beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import * as repository from '@/lib/drawer/drawerRepository';
import { createDrawerCommandEngine, createUpdateItemContentCommand } from '@/lib/drawer/drawerCommandEngine';
import { DrawerNotFoundError } from '@/lib/drawer/drawerErrors';
import { createDrawerItemSink } from './drawerItemSink';

// -- Type Imports --
import type { Card } from '@/lib/types/character';
import type { DrawerItemContent } from '@/lib/types/drawer';

/*
 * The window sink against the real repository and command engine (fake-indexeddb). The engine does not
 * serialize, so the sink must: two rapid commits land in order and undo walks back one step at a time. A
 * missing row tombstones the sink without throwing, every later commit is dropped, and nothing is re-created.
 */

const card = (flavor: string, isFlipped = false): Card =>
   ({ id: 'card-1', title: 'Hag', isFlipped, cardType: 'CHALLENGE_CARD', details: { game: 'LEGENDS', flavor } } as unknown as Card);

const flavorOf = (content: DrawerItemContent | undefined) => ((content as Card).details as unknown as { flavor: string }).flavor;

async function seedItem(content: Card): Promise<string> {
   const record = await repository.createItem({ name: 'Hag', game: 'LEGENDS', type: 'CHALLENGE_CARD', content, parentFolderId: null });
   return record.id;
}

function engineSink(itemId: string, onTombstone = vi.fn()) {
   const engine = createDrawerCommandEngine();
   const execute = vi.fn((id: string, content: DrawerItemContent) => engine.execute(createUpdateItemContentCommand(id, content)));
   const sink = createDrawerItemSink({ itemId, readStored: repository.getItem, execute, onTombstone });
   return { engine, execute, sink, onTombstone };
}

beforeEach(async () => {
   await drawerDatabase.folders.clear();
   await drawerDatabase.items.clear();
   await drawerDatabase.meta.clear();
});

describe('createDrawerItemSink', () => {
   it('runs two rapid commits in order, and undo restores the original in two steps', async () => {
      const itemId = await seedItem(card('original'));
      const { engine, sink } = engineSink(itemId);

      void sink.commit(card('first'));
      void sink.commit(card('second'));
      expect(sink.pending()).toBe(true);
      await sink.idle();

      expect(sink.pending()).toBe(false);
      expect(flavorOf((await repository.getItem(itemId))?.content)).toBe('second');
      await engine.undo();
      expect(flavorOf((await repository.getItem(itemId))?.content)).toBe('first');
      await engine.undo();
      expect(flavorOf((await repository.getItem(itemId))?.content)).toBe('original');
   });

   it('takes display state from the stored row and skips a display-only change', async () => {
      const itemId = await seedItem(card('original'));
      const { engine, execute, sink } = engineSink(itemId);

      await sink.commit(card('original', true));
      expect(execute).not.toHaveBeenCalled();
      expect(engine.canUndo()).toBe(false);

      await sink.commit(card('edited', true));
      const stored = (await repository.getItem(itemId))?.content as Card;
      expect(flavorOf(stored)).toBe('edited');
      expect(stored.isFlipped).toBe(false);
   });

   it('drops every commit after a tombstone and never re-creates the row', async () => {
      const itemId = await seedItem(card('original'));
      const { execute, sink, onTombstone } = engineSink(itemId);
      await repository.deleteItem(itemId);

      await sink.commit(card('late edit'));
      await sink.commit(card('later edit'));

      expect(sink.isTombstoned()).toBe(true);
      expect(onTombstone).toHaveBeenCalledOnce();
      expect(execute).not.toHaveBeenCalled();
      expect(await repository.getItem(itemId)).toBeUndefined();
   });

   it('turns a row that vanished before the write into a tombstone without throwing', async () => {
      const itemId = await seedItem(card('original'));
      const stale = await repository.getItem(itemId);
      await repository.deleteItem(itemId);
      const onTombstone = vi.fn();
      const engine = createDrawerCommandEngine();
      const sink = createDrawerItemSink({
         itemId,
         // A read that still sees the row, as if it was deleted between the read and the write.
         readStored: async () => stale,
         execute: (id, content) => engine.execute(createUpdateItemContentCommand(id, content)),
         onTombstone,
      });

      await expect(sink.commit(card('flush on close'))).resolves.toBeUndefined();
      expect(sink.isTombstoned()).toBe(true);
      expect(onTombstone).toHaveBeenCalledOnce();
      expect(await repository.getItem(itemId)).toBeUndefined();
   });

   it('keeps the queue alive after a failed write', async () => {
      const itemId = await seedItem(card('original'));
      const execute = vi.fn()
         .mockRejectedValueOnce(new Error('disk full'))
         .mockImplementation((id: string, content: DrawerItemContent) => repository.updateItemContent(id, content));
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const sink = createDrawerItemSink({ itemId, readStored: repository.getItem, execute });

      void sink.commit(card('lost'));
      await sink.commit(card('kept'));

      expect(error).toHaveBeenCalledOnce();
      expect(sink.isTombstoned()).toBe(false);
      expect(flavorOf((await repository.getItem(itemId))?.content)).toBe('kept');
      error.mockRestore();
   });

   it('reports a missing row as DrawerNotFoundError from the real command', async () => {
      const engine = createDrawerCommandEngine();
      await expect(engine.execute(createUpdateItemContentCommand('missing', card('x')))).rejects.toBeInstanceOf(DrawerNotFoundError);
   });
});
