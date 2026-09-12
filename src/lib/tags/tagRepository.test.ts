// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';
import cuid from 'cuid';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createItem, deleteItem, createFolder, deleteFolder, clearAllDrawerData } from '@/lib/drawer/drawerRepository';
import { collectReferencedAssetHashes } from '@/lib/assets/collectReferencedAssetHashes';
import * as repository from './tagRepository';

// -- Type Imports --
import type { DrawerItemContent } from '@/lib/types/drawer';

/*
 * Unit tests for the tagging substrate against fake-indexeddb. Covers tag CRUD +
 * fractional ordering, soft-delete/restore (memberships survive), the entity-side
 * cascade (a deleted item/folder reaps its assignments), idempotent assignment (the
 * unique compound index), member listing, purge, identity matching, merging (re-point +
 * dedupe), and the asset-GC contributor.
 */

/** A drawer item to hang assignments on; content is irrelevant to tagging, so a bare stub is enough. */
function addDrawerItem(id: string): Promise<unknown> {
   return createItem({
      id,
      name: id,
      game: 'NEUTRAL',
      type: 'NOTE',
      content: { id, title: id, body: '' } as unknown as DrawerItemContent,
      parentFolderId: null,
   });
}

beforeEach(async () => {
   await drawerDatabase.tags.clear();
   await drawerDatabase.tagAssignments.clear();
   await drawerDatabase.items.clear();
   await drawerDatabase.folders.clear();
});

describe('tag definitions', () => {
   it('creates a tag active, with a minted id and matching created/updated timestamps', async () => {
      const tag = await repository.createTag({ name: 'NPC', icon: 'user' });

      expect(typeof tag.id).toBe('string');
      expect(tag.id.length).toBeGreaterThan(0);
      expect(tag.name).toBe('NPC');
      expect(tag.icon).toBe('user');
      expect(tag.imageAssetHash).toBeNull();
      expect(tag.description).toBe('');
      expect(tag.color).toBeNull();
      expect(tag.display).toBe('full');
      expect(tag.deletedAt).toBeNull();
      expect(tag.updatedAt).toBe(tag.createdAt);
   });

   it('creates with a supplied display mode, and updates it', async () => {
      const tag = await repository.createTag({ name: 'NPC', icon: 'user', display: 'icon' });
      expect(tag.display).toBe('icon');

      await repository.updateTag(tag.id, { display: 'label' });
      expect((await repository.getTagById(tag.id))?.display).toBe('label');
   });

   it('backfills a missing display to the default on read', async () => {
      // A row that predates the field: written straight to Dexie without `display`.
      const legacy = await repository.createTag({ name: 'Legacy', icon: 'i' });
      await drawerDatabase.tags.update(legacy.id, { display: undefined });

      expect((await repository.getTagById(legacy.id))?.display).toBe('full');
      expect((await repository.listActiveTags())[0].display).toBe('full');
   });

   it('appends each new tag after the last active one (ascending order keys)', async () => {
      const a = await repository.createTag({ name: 'A', icon: 'i' });
      const b = await repository.createTag({ name: 'B', icon: 'i' });
      const c = await repository.createTag({ name: 'C', icon: 'i' });

      expect(a.order < b.order).toBe(true);
      expect(b.order < c.order).toBe(true);

      const active = await repository.listActiveTags();
      expect(active.map((tag) => tag.name)).toEqual(['A', 'B', 'C']);
   });

   it('updates a tag and bumps updatedAt without touching createdAt', async () => {
      const tag = await repository.createTag({ name: 'Old', icon: 'i' });
      await new Promise((resolve) => setTimeout(resolve, 3));

      await repository.updateTag(tag.id, { name: 'New', color: '#abc', imageAssetHash: 'img-1' });

      const updated = await repository.getTagById(tag.id);
      expect(updated?.name).toBe('New');
      expect(updated?.color).toBe('#abc');
      expect(updated?.imageAssetHash).toBe('img-1');
      expect(updated?.createdAt).toBe(tag.createdAt);
      expect(updated?.updatedAt).toBeGreaterThan(tag.updatedAt);
   });

   it('soft-deletes a tag: hidden from active queries but the row and its assignments survive', async () => {
      const tag = await repository.createTag({ name: 'Region', icon: 'i' });
      await repository.assignTag('drawerItem', 'item-1', tag.id);

      await repository.softDeleteTag(tag.id);

      expect(await repository.listActiveTags()).toEqual([]);
      const row = await repository.getTagById(tag.id);
      expect(row).toBeDefined();
      expect(typeof row?.deletedAt).toBe('number');
      // The membership row is untouched by a soft-delete.
      expect(await repository.listMembers(tag.id)).toHaveLength(1);
   });

   it('restores a soft-deleted tag, bringing its memberships back to the active view', async () => {
      const tag = await repository.createTag({ name: 'Region', icon: 'i' });
      await repository.assignTag('drawerItem', 'item-1', tag.id);
      await repository.softDeleteTag(tag.id);
      expect(await repository.getTagsForEntity('drawerItem', 'item-1')).toEqual([]);

      await repository.restoreTag(tag.id);

      expect(await repository.listActiveTags()).toHaveLength(1);
      const forEntity = await repository.getTagsForEntity('drawerItem', 'item-1');
      expect(forEntity.map((t) => t.id)).toEqual([tag.id]);
   });

   it('purges a tag: hard-deletes the row and reaps its assignments', async () => {
      const tag = await repository.createTag({ name: 'Temp', icon: 'i' });
      await repository.assignTag('drawerItem', 'item-1', tag.id);
      await repository.assignTag('mapLocation', 'loc-1', tag.id);

      await repository.purgeTag(tag.id);

      expect(await repository.getTagById(tag.id)).toBeUndefined();
      expect(await repository.listMembers(tag.id)).toEqual([]);
   });
});

describe('assignments', () => {
   it('returns only ACTIVE tags for an entity, ordered by tag order', async () => {
      const a = await repository.createTag({ name: 'A', icon: 'i' });
      const b = await repository.createTag({ name: 'B', icon: 'i' });
      const c = await repository.createTag({ name: 'C', icon: 'i' });
      // Assign out of order; the result must still sort by tag order.
      await repository.assignTag('drawerItem', 'item-1', c.id);
      await repository.assignTag('drawerItem', 'item-1', a.id);
      await repository.assignTag('drawerItem', 'item-1', b.id);
      await repository.softDeleteTag(b.id);

      const tags = await repository.getTagsForEntity('drawerItem', 'item-1');

      expect(tags.map((t) => t.id)).toEqual([a.id, c.id]);
   });

   it('round-trips a boardElement assignment (the entity-type union extension needs no per-type code)', async () => {
      const tag = await repository.createTag({ name: 'Faction', icon: 'i' });

      await repository.assignTag('boardElement', 'board-item-1', tag.id);

      expect((await repository.getTagsForEntity('boardElement', 'board-item-1')).map((t) => t.id)).toEqual([tag.id]);
      // Scoped to its kind, and off the other kinds keyed by the same raw id.
      expect(await repository.listMembers(tag.id, 'boardElement')).toHaveLength(1);
      expect(await repository.getTagsForEntity('drawerItem', 'board-item-1')).toEqual([]);
   });

   it('lists members scoped to an entity type and unscoped', async () => {
      const tag = await repository.createTag({ name: 'Shared', icon: 'i' });
      await repository.assignTag('drawerItem', 'item-1', tag.id);
      await repository.assignTag('drawerItem', 'item-2', tag.id);
      await repository.assignTag('mapLocation', 'loc-1', tag.id);

      const all = await repository.listMembers(tag.id);
      expect(all).toHaveLength(3);

      const drawerOnly = await repository.listMembers(tag.id, 'drawerItem');
      expect(drawerOnly.map((m) => m.entityId).sort()).toEqual(['item-1', 'item-2']);

      const mapOnly = await repository.listMembers(tag.id, 'mapLocation');
      expect(mapOnly.map((m) => m.entityId)).toEqual(['loc-1']);
   });

   it('is idempotent, and the unique compound index rejects a raw duplicate', async () => {
      const tag = await repository.createTag({ name: 'Once', icon: 'i' });

      const first = await repository.assignTag('drawerItem', 'item-1', tag.id);
      const second = await repository.assignTag('drawerItem', 'item-1', tag.id);
      expect(second.id).toBe(first.id);
      expect(await repository.listMembers(tag.id)).toHaveLength(1);

      // Storage-layer guarantee: adding the same triple directly is rejected.
      await expect(
         drawerDatabase.tagAssignments.add({ id: cuid(), tagId: tag.id, entityType: 'drawerItem', entityId: 'item-1', createdAt: Date.now() }),
      ).rejects.toThrow();
   });

   it('unassigns a tag and is idempotent for an absent membership', async () => {
      const tag = await repository.createTag({ name: 'Loose', icon: 'i' });
      await repository.assignTag('drawerItem', 'item-1', tag.id);

      await repository.unassignTag('drawerItem', 'item-1', tag.id);
      expect(await repository.listMembers(tag.id)).toEqual([]);

      await repository.unassignTag('drawerItem', 'item-1', tag.id); // already gone -> no throw
   });
});

describe('entity-delete cascade', () => {
   it('reaps a deleted drawer item\'s assignments (the entity is truly gone)', async () => {
      const tag = await repository.createTag({ name: 'On Item', icon: 'i' });
      await addDrawerItem('item-1');
      await repository.assignTag('drawerItem', 'item-1', tag.id);

      await deleteItem('item-1');

      expect(await repository.listMembers(tag.id)).toEqual([]);
      // The tag definition itself is untouched.
      expect(await repository.getTagById(tag.id)).toBeDefined();
   });

   it('reaps assignments of every item in a deleted folder subtree', async () => {
      const tag = await repository.createTag({ name: 'In Folder', icon: 'i' });
      const folder = await createFolder({ name: 'F', parentFolderId: null });
      const child = await createFolder({ name: 'C', parentFolderId: folder.id });
      await createItem({ id: 'top', name: 'top', game: 'NEUTRAL', type: 'NOTE', content: {} as DrawerItemContent, parentFolderId: folder.id });
      await createItem({ id: 'deep', name: 'deep', game: 'NEUTRAL', type: 'NOTE', content: {} as DrawerItemContent, parentFolderId: child.id });
      await repository.assignTag('drawerItem', 'top', tag.id);
      await repository.assignTag('drawerItem', 'deep', tag.id);

      await deleteFolder(folder.id);

      expect(await repository.listMembers(tag.id)).toEqual([]);
   });

   it('reaps drawer-item assignments on a full drawer clear (tag definitions survive)', async () => {
      const tag = await repository.createTag({ name: 'Everywhere', icon: 'i' });
      await addDrawerItem('item-1');
      await repository.assignTag('drawerItem', 'item-1', tag.id);
      await repository.assignTag('mapLocation', 'loc-1', tag.id);

      await clearAllDrawerData();

      // Drawer-item memberships gone; a non-drawer membership and the tag itself remain.
      expect(await repository.listMembers(tag.id, 'drawerItem')).toEqual([]);
      expect(await repository.listMembers(tag.id, 'mapLocation')).toHaveLength(1);
      expect(await repository.getTagById(tag.id)).toBeDefined();
   });
});

describe('findActiveTagByIdentity', () => {
   it('matches by normalized name (case- and space-insensitive)', async () => {
      const tag = await repository.createTag({ name: 'NPC', icon: 'user' });

      expect((await repository.findActiveTagByIdentity('npc'))?.id).toBe(tag.id);
      expect((await repository.findActiveTagByIdentity('  NPC  '))?.id).toBe(tag.id);
      expect((await repository.findActiveTagByIdentity('nPc'))?.id).toBe(tag.id);
   });

   it('ignores a soft-deleted tag of the same name', async () => {
      const tag = await repository.createTag({ name: 'Region', icon: 'i' });
      await repository.softDeleteTag(tag.id);

      expect(await repository.findActiveTagByIdentity('Region')).toBeUndefined();
   });

   it('returns undefined when no active tag matches', async () => {
      await repository.createTag({ name: 'NPC', icon: 'user' });

      expect(await repository.findActiveTagByIdentity('Location')).toBeUndefined();
   });
});

describe('mergeTags', () => {
   it('re-points a loser\'s memberships onto the survivor and deletes the loser definition', async () => {
      const survivor = await repository.createTag({ name: 'Keep', icon: 'i' });
      const loser = await repository.createTag({ name: 'Drop', icon: 'i' });
      await repository.assignTag('drawerItem', 'item-1', loser.id);
      await repository.assignTag('drawerItem', 'item-2', loser.id);

      const moved = await repository.mergeTags(survivor.id, [loser.id]);

      expect(moved).toBe(2);
      expect(await repository.getTagById(loser.id)).toBeUndefined();
      expect(await repository.listMembers(loser.id)).toEqual([]);
      const survivorMembers = await repository.listMembers(survivor.id);
      expect(survivorMembers.map((m) => m.entityId).sort()).toEqual(['item-1', 'item-2']);
   });

   it('dedupes an entity the survivor already carries, across both entity types (no index violation)', async () => {
      const survivor = await repository.createTag({ name: 'Keep', icon: 'i' });
      const loser = await repository.createTag({ name: 'Drop', icon: 'i' });
      // Shared on both kinds, plus one loser-only of each kind.
      await repository.assignTag('drawerItem', 'shared', survivor.id);
      await repository.assignTag('drawerItem', 'shared', loser.id);
      await repository.assignTag('mapLocation', 'loc-shared', survivor.id);
      await repository.assignTag('mapLocation', 'loc-shared', loser.id);
      await repository.assignTag('drawerItem', 'item-only', loser.id);
      await repository.assignTag('mapLocation', 'loc-only', loser.id);

      const moved = await repository.mergeTags(survivor.id, [loser.id]);

      // Only the two loser-only entities move; the two shared ones are dropped as dedupes.
      expect(moved).toBe(2);
      const members = await repository.listMembers(survivor.id);
      // One row per entity: the two shared stay single, the two loser-only are added.
      expect(members.map((m) => `${m.entityType}:${m.entityId}`).sort()).toEqual([
         'drawerItem:item-only',
         'drawerItem:shared',
         'mapLocation:loc-only',
         'mapLocation:loc-shared',
      ]);
   });

   it('merges multiple losers at once, deduping a shared entity across them', async () => {
      const survivor = await repository.createTag({ name: 'Keep', icon: 'i' });
      const loserA = await repository.createTag({ name: 'A', icon: 'i' });
      const loserB = await repository.createTag({ name: 'B', icon: 'i' });
      await repository.assignTag('drawerItem', 'shared', loserA.id);
      await repository.assignTag('drawerItem', 'shared', loserB.id);
      await repository.assignTag('drawerItem', 'a-only', loserA.id);
      await repository.assignTag('drawerItem', 'b-only', loserB.id);

      const moved = await repository.mergeTags(survivor.id, [loserA.id, loserB.id]);

      // 'shared' counts once despite two losers carrying it.
      expect(moved).toBe(3);
      expect(await repository.getTagById(loserA.id)).toBeUndefined();
      expect(await repository.getTagById(loserB.id)).toBeUndefined();
      const members = await repository.listMembers(survivor.id);
      expect(members.map((m) => m.entityId).sort()).toEqual(['a-only', 'b-only', 'shared']);
   });

   it('is a no-op for empty losers and for a loser equal to the survivor', async () => {
      const survivor = await repository.createTag({ name: 'Keep', icon: 'i' });
      await repository.assignTag('drawerItem', 'item-1', survivor.id);

      expect(await repository.mergeTags(survivor.id, [])).toBe(0);
      expect(await repository.mergeTags(survivor.id, [survivor.id])).toBe(0);

      // The survivor and its membership are untouched.
      expect(await repository.getTagById(survivor.id)).toBeDefined();
      expect(await repository.listMembers(survivor.id)).toHaveLength(1);
   });
});

describe('asset GC contributor', () => {
   it('counts an active tag\'s image hash as referenced', async () => {
      await repository.createTag({ name: 'Pic', icon: 'i', imageAssetHash: 'tag-img-active' });

      const referenced = await collectReferencedAssetHashes();

      expect(referenced.has('tag-img-active')).toBe(true);
   });

   it('keeps a soft-deleted tag\'s image referenced (so restore stays whole)', async () => {
      const tag = await repository.createTag({ name: 'Pic', icon: 'i', imageAssetHash: 'tag-img-deleted' });
      await repository.softDeleteTag(tag.id);

      const referenced = await collectReferencedAssetHashes();

      expect(referenced.has('tag-img-deleted')).toBe(true);
   });

   it('frees a tag\'s image only once the tag is purged', async () => {
      const tag = await repository.createTag({ name: 'Pic', icon: 'i', imageAssetHash: 'tag-img-purge' });
      expect((await collectReferencedAssetHashes()).has('tag-img-purge')).toBe(true);

      await repository.purgeTag(tag.id);

      expect((await collectReferencedAssetHashes()).has('tag-img-purge')).toBe(false);
   });

   it('ignores an icon-only tag (null image hash)', async () => {
      await repository.createTag({ name: 'Iconic', icon: 'i' });

      const referenced = await collectReferencedAssetHashes();

      expect(referenced.size).toBe(0);
   });
});
