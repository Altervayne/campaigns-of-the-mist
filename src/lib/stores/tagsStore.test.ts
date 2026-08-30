// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import * as repository from '@/lib/tags/tagRepository';
import { useTagsStore } from './tagsStore';

/*
 * Tests for the reactive tags store against fake-indexeddb: the library load hydrates and is
 * idempotent; create/softDelete/restore/reorder reconcile the active list against persisted truth;
 * and the per-entity assignment cache tracks assign/unassign/toggle. The repository stays the sole
 * writer of `db.tags` / `db.tagAssignments`.
 */

beforeEach(async () => {
   await drawerDatabase.tags.clear();
   await drawerDatabase.tagAssignments.clear();
   useTagsStore.setState({ tags: [], deletedTags: [], loaded: false, isLoading: false, entityTagCache: {}, revision: 0 });
});

/** The store's actions, fetched fresh each call (the object is stable across renders). */
const actions = () => useTagsStore.getState().actions;

describe('tags store - library', () => {
   it('loads the order-sorted active list and marks itself loaded', async () => {
      const a = await repository.createTag({ name: 'A', icon: 'a' });
      const b = await repository.createTag({ name: 'B', icon: 'b' });

      await actions().load();

      const state = useTagsStore.getState();
      expect(state.loaded).toBe(true);
      expect(state.isLoading).toBe(false);
      expect(state.tags.map((tag) => tag.id)).toEqual([a.id, b.id]);
   });

   it('does not re-read after the first successful load', async () => {
      await actions().load();
      // A tag added straight through the repo bypasses the store; a second load must NOT pick it up.
      await repository.createTag({ name: 'Late', icon: 'late' });

      await actions().load();

      expect(useTagsStore.getState().tags).toHaveLength(0);
   });

   it('create appends to the active list and returns the record', async () => {
      const record = await actions().create({ name: 'NPC', icon: 'user' });

      expect(record.name).toBe('NPC');
      expect(useTagsStore.getState().tags.map((tag) => tag.id)).toEqual([record.id]);
   });

   it('threads the display mode through create and update', async () => {
      const record = await actions().create({ name: 'NPC', icon: 'user' });
      expect(record.display).toBe('full');

      await actions().update(record.id, { display: 'icon' });
      expect(useTagsStore.getState().tags.find((tag) => tag.id === record.id)?.display).toBe('icon');
   });

   it('softDelete hides a tag from the active list; restore brings it back', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });
      const b = await actions().create({ name: 'B', icon: 'b' });

      await actions().softDelete(a.id);
      expect(useTagsStore.getState().tags.map((tag) => tag.id)).toEqual([b.id]);

      await actions().restore(a.id);
      expect(useTagsStore.getState().tags.map((tag) => tag.id)).toEqual([a.id, b.id]);
   });

   it('purge drops a tag from the active list for good', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });
      await actions().purge(a.id);

      expect(useTagsStore.getState().tags).toHaveLength(0);
      expect(await repository.getTagById(a.id)).toBeUndefined();
   });

   it('softDelete moves a tag into the deleted list; restore takes it back out', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });

      await actions().softDelete(a.id);
      let state = useTagsStore.getState();
      expect(state.tags).toHaveLength(0);
      expect(state.deletedTags.map((tag) => tag.id)).toEqual([a.id]);

      await actions().restore(a.id);
      state = useTagsStore.getState();
      expect(state.tags.map((tag) => tag.id)).toEqual([a.id]);
      expect(state.deletedTags).toHaveLength(0);
   });

   it('the deleted list is most-recently-deleted first', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });
      const b = await actions().create({ name: 'B', icon: 'b' });

      await actions().softDelete(a.id);
      await actions().softDelete(b.id);

      expect(useTagsStore.getState().deletedTags.map((tag) => tag.id)).toEqual([b.id, a.id]);
   });

   it('purge drops a tag from the deleted list too', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });
      await actions().softDelete(a.id);
      await actions().purge(a.id);

      expect(useTagsStore.getState().deletedTags).toHaveLength(0);
   });

   it('load hydrates both the active and deleted lists', async () => {
      const a = await repository.createTag({ name: 'A', icon: 'a' });
      const b = await repository.createTag({ name: 'B', icon: 'b' });
      await repository.softDeleteTag(b.id);

      await actions().load();

      const state = useTagsStore.getState();
      expect(state.tags.map((tag) => tag.id)).toEqual([a.id]);
      expect(state.deletedTags.map((tag) => tag.id)).toEqual([b.id]);
   });

   it('reorder moves a tag and rewrites only its own order key', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });
      const b = await actions().create({ name: 'B', icon: 'b' });
      const c = await actions().create({ name: 'C', icon: 'c' });
      const orderB = b.order;

      // Move C (index 2) to the front (index 0).
      await actions().reorder(2, 0);

      const state = useTagsStore.getState();
      expect(state.tags.map((tag) => tag.id)).toEqual([c.id, a.id, b.id]);
      // A and B were not rewritten; only C's order moved.
      expect(state.tags.find((tag) => tag.id === b.id)?.order).toBe(orderB);
   });

   it('reorder is a no-op for out-of-range indices', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });
      const b = await actions().create({ name: 'B', icon: 'b' });

      await actions().reorder(0, 5);

      expect(useTagsStore.getState().tags.map((tag) => tag.id)).toEqual([a.id, b.id]);
   });
});

describe('tags store - assignment cache', () => {
   const ENTITY = { type: 'drawerItem' as const, id: 'item-1' };

   it('loadEntityTags populates the cache with applied active-tag ids', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });
      await actions().assign(ENTITY.type, ENTITY.id, a.id);
      // Clear the cache so loadEntityTags is what repopulates it.
      useTagsStore.setState({ entityTagCache: {} });

      await actions().loadEntityTags(ENTITY.type, ENTITY.id);

      expect(actions().getEntityTagIds(ENTITY.type, ENTITY.id)).toEqual([a.id]);
   });

   it('assign then unassign updates the cache', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });

      await actions().assign(ENTITY.type, ENTITY.id, a.id);
      expect(actions().getEntityTagIds(ENTITY.type, ENTITY.id)).toEqual([a.id]);

      await actions().unassign(ENTITY.type, ENTITY.id, a.id);
      expect(actions().getEntityTagIds(ENTITY.type, ENTITY.id)).toEqual([]);
   });

   it('toggle applies when absent and removes when present', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });

      await actions().toggle(ENTITY.type, ENTITY.id, a.id);
      expect(actions().getEntityTagIds(ENTITY.type, ENTITY.id)).toEqual([a.id]);

      await actions().toggle(ENTITY.type, ENTITY.id, a.id);
      expect(actions().getEntityTagIds(ENTITY.type, ENTITY.id)).toEqual([]);
   });

   it('getEntityTagIds returns [] for an entity never loaded', () => {
      expect(actions().getEntityTagIds(ENTITY.type, 'never-touched')).toEqual([]);
   });

   it('every write bumps the revision so dependent views can re-run', async () => {
      const start = useTagsStore.getState().revision;
      const a = await actions().create({ name: 'A', icon: 'a' });
      const afterCreate = useTagsStore.getState().revision;
      expect(afterCreate).toBeGreaterThan(start);

      await actions().assign(ENTITY.type, ENTITY.id, a.id);
      const afterAssign = useTagsStore.getState().revision;
      expect(afterAssign).toBeGreaterThan(afterCreate);

      // toggle delegates to unassign here, so it inherits the bump.
      await actions().toggle(ENTITY.type, ENTITY.id, a.id);
      expect(useTagsStore.getState().revision).toBeGreaterThan(afterAssign);
   });

   it('a read path (loadEntityTags) does not bump the revision', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });
      await actions().assign(ENTITY.type, ENTITY.id, a.id);
      const before = useTagsStore.getState().revision;

      await actions().loadEntityTags(ENTITY.type, ENTITY.id);

      expect(useTagsStore.getState().revision).toBe(before);
   });

   it('a soft-deleted tag drops out of an entity cache reload', async () => {
      const a = await actions().create({ name: 'A', icon: 'a' });
      await actions().assign(ENTITY.type, ENTITY.id, a.id);

      await actions().softDelete(a.id);
      await actions().loadEntityTags(ENTITY.type, ENTITY.id);

      // getTagsForEntity drops soft-deleted tags, so the cache no longer lists it.
      expect(actions().getEntityTagIds(ENTITY.type, ENTITY.id)).toEqual([]);
   });
});
