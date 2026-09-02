// -- Library Imports --
import { Dexie } from 'dexie';
import cuid from 'cuid';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { generateKeyBetween } from './fractionalIndex';
import { DEFAULT_TAG_DISPLAY, normalizeTagRecord } from './tagRecords';

// -- Type Imports --
import type { TagRecord, TagAssignmentRecord, TaggableEntityType, TagDisplayMode } from './tagRecords';

/*
 * Framework-agnostic data-access layer for the tagging substrate. Pure persistence:
 * no React, no zustand, no toasts, no console. Two stores: `tags` (definitions) and
 * `tagAssignments` (the generic `(entityType, entityId, tagId)` join). Applying a tag
 * touches no entity row, keeping tags off each surface's content/undo.
 *
 * Deletion is asymmetric by design:
 * - a TAG soft-deletes (a `deletedAt` marker); its assignments survive so a restore
 *   brings memberships back, and active queries just hide it. `purgeTag` is the genuine
 *   hard delete that also reaps assignments.
 * - an ENTITY is gone for good, so its assignment rows hard-reap in the delete
 *   transaction (see the drawer repository's item/folder delete paths).
 */

// ==================
//  Tag definitions
// ==================

/** Lists active tags (`deletedAt == null`), ordered by their fractional `order`. */
export async function listActiveTags(): Promise<TagRecord[]> {
   // `deletedAt: null` is not indexable, so sort by the `order` index and filter in memory.
   const active = await db.tags.orderBy('order').filter((tag) => tag.deletedAt === null).toArray();
   return active.map(normalizeTagRecord);
}

/** Every tag row, active and soft-deleted (the asset GC needs both so a deleted tag's image survives). */
export async function listAllTags(): Promise<TagRecord[]> {
   return (await db.tags.toArray()).map(normalizeTagRecord);
}

/** Lists soft-deleted tags (`deletedAt != null`), most-recently-deleted first (the order the restore section shows). */
export async function listDeletedTags(): Promise<TagRecord[]> {
   const deleted = await db.tags.filter((tag) => tag.deletedAt !== null).toArray();
   return deleted.sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0)).map(normalizeTagRecord);
}

/** Loads a single tag by id, or `undefined` if it does not exist. */
export async function getTagById(id: string): Promise<TagRecord | undefined> {
   const tag = await db.tags.get(id);
   return tag ? normalizeTagRecord(tag) : undefined;
}

/** The fields a caller supplies when creating a tag; identity, order, and timestamps are assigned here. */
export interface CreateTagInput {
   name: string;
   icon: string;
   imageAssetHash?: string | null;
   description?: string;
   color?: string | null;
   display?: TagDisplayMode;
}

/**
 * Creates a tag appended after the current last ACTIVE tag (a fractional `order` key
 * past its own, so no sibling is rewritten). Reads the last active tag and inserts in
 * one transaction so concurrent creates cannot collide on `order`.
 */
export function createTag(input: CreateTagInput): Promise<TagRecord> {
   return db.transaction('rw', db.tags, async () => {
      const active = await db.tags.orderBy('order').filter((tag) => tag.deletedAt === null).toArray();
      const last = active.at(-1) ?? null;
      const now = Date.now();
      const record: TagRecord = {
         id: cuid(),
         name: input.name,
         icon: input.icon,
         imageAssetHash: input.imageAssetHash ?? null,
         description: input.description ?? '',
         color: input.color ?? null,
         display: input.display ?? DEFAULT_TAG_DISPLAY,
         order: generateKeyBetween(last?.order ?? null, null),
         deletedAt: null,
         createdAt: now,
         updatedAt: now,
      };
      await db.tags.add(record);
      return record;
   });
}

/** The mutable appearance fields of a tag (identity, order, and lifecycle timestamps are managed elsewhere). */
export type UpdateTagChanges = Partial<Pick<TagRecord, 'name' | 'icon' | 'imageAssetHash' | 'description' | 'color' | 'display'>>;

/** Edits a tag's appearance, bumping `updatedAt`. A no-op when the id is absent. */
export async function updateTag(id: string, changes: UpdateTagChanges): Promise<void> {
   await db.tags.update(id, { ...changes, updatedAt: Date.now() });
}

/**
 * Persists a tag's fractional sort key, bumping `updatedAt`. The key is computed between
 * neighbors upstream, so a reorder rewrites this one row and no sibling. A no-op when the id is absent.
 */
export async function reorderTag(id: string, order: string): Promise<void> {
   await db.tags.update(id, { order, updatedAt: Date.now() });
}

/** Soft-deletes a tag: marks `deletedAt` (hiding it from active queries) while keeping its assignments. */
export async function softDeleteTag(id: string): Promise<void> {
   const now = Date.now();
   await db.tags.update(id, { deletedAt: now, updatedAt: now });
}

/** Restores a soft-deleted tag, clearing `deletedAt`; its surviving assignments become visible again. */
export async function restoreTag(id: string): Promise<void> {
   await db.tags.update(id, { deletedAt: null, updatedAt: Date.now() });
}

/**
 * Hard-deletes a tag and reaps every assignment referencing it, in one transaction.
 * The genuine "permanently delete" - distinct from the reversible {@link softDeleteTag}.
 */
export function purgeTag(id: string): Promise<void> {
   return db.transaction('rw', db.tags, db.tagAssignments, async () => {
      await db.tagAssignments.where('tagId').equals(id).delete();
      await db.tags.delete(id);
   });
}

// ==================
//  Assignments (the join)
// ==================

/**
 * Applies `tagId` to entity `(entityType, entityId)`, returning the membership row.
 * Idempotent: the unique compound index rejects a duplicate, in which case the
 * existing row is returned unchanged.
 */
export async function assignTag(
   entityType: TaggableEntityType,
   entityId: string,
   tagId: string,
): Promise<TagAssignmentRecord> {
   const record: TagAssignmentRecord = { id: cuid(), tagId, entityType, entityId, createdAt: Date.now() };
   try {
      await db.tagAssignments.add(record);
      return record;
   } catch (error) {
      // A rejected add means the triple already exists; hand back the row that is already there.
      const existing = await db.tagAssignments
         .where('[tagId+entityType+entityId]')
         .equals([tagId, entityType, entityId])
         .first();
      if (existing) return existing;
      throw error;
   }
}

/** Removes `tagId` from entity `(entityType, entityId)`. Idempotent: absent membership is a no-op. */
export async function unassignTag(
   entityType: TaggableEntityType,
   entityId: string,
   tagId: string,
): Promise<void> {
   await db.tagAssignments.where('[tagId+entityType+entityId]').equals([tagId, entityType, entityId]).delete();
}

/**
 * The ACTIVE tags applied to entity `(entityType, entityId)`, ordered by tag `order`.
 * Joins the entity's assignment rows against `tags`, dropping soft-deleted tags.
 */
export function getTagsForEntity(entityType: TaggableEntityType, entityId: string): Promise<TagRecord[]> {
   return db.transaction('r', db.tagAssignments, db.tags, async () => {
      const assignments = await db.tagAssignments.where('[entityType+entityId]').equals([entityType, entityId]).toArray();
      if (assignments.length === 0) return [];
      const tags = await db.tags.bulkGet(assignments.map((assignment) => assignment.tagId));
      return tags
         .filter((tag): tag is TagRecord => tag != null && tag.deletedAt === null)
         .map(normalizeTagRecord)
         .sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0));
   });
}

/**
 * The membership rows for `tagId`, optionally narrowed to one `entityType`. Returns the
 * assignment records (each an entity ref); the caller resolves them to entities.
 */
export function listMembers(tagId: string, entityType?: TaggableEntityType): Promise<TagAssignmentRecord[]> {
   if (entityType) {
      return db.tagAssignments.where('[tagId+entityType]').equals([tagId, entityType]).toArray();
   }
   return db.tagAssignments.where('tagId').equals(tagId).toArray();
}

// ==================
//  Entity-delete cascade
// ==================

/**
 * Hard-reaps every assignment for entity `(entityType, entityId)`. Called from an
 * entity's own delete path (a truly-gone entity keeps no memberships), so it runs
 * inside that delete's transaction - which must already include `tagAssignments`.
 */
export function reapEntityAssignments(entityType: TaggableEntityType, entityId: string): Promise<number> {
   return db.tagAssignments.where('[entityType+entityId]').equals([entityType, entityId]).delete();
}

/**
 * Hard-reaps every assignment for many entities of one kind (a folder-subtree delete
 * removes many drawer items at once). Runs inside the caller's delete transaction.
 */
export function reapEntityAssignmentsBulk(entityType: TaggableEntityType, entityIds: string[]): Promise<number> {
   if (entityIds.length === 0) return Promise.resolve(0);
   return db.tagAssignments
      .where('[entityType+entityId]')
      .anyOf(entityIds.map((id) => [entityType, id]))
      .delete();
}

/**
 * The assignment rows for many entities of one kind, for a snapshot before an entity delete (a reversible
 * map delete captures its places' `mapLocation` links so undo re-inserts them). Returns the rows verbatim.
 */
export function listAssignmentsForEntities(entityType: TaggableEntityType, entityIds: string[]): Promise<TagAssignmentRecord[]> {
   if (entityIds.length === 0) return Promise.resolve([]);
   return db.tagAssignments.where('[entityType+entityId]').anyOf(entityIds.map((id) => [entityType, id])).toArray();
}

/**
 * Re-inserts assignment rows verbatim (bulk `put`, no id minting), reviving the memberships a reaped entity
 * carried. Idempotent and id-stable. Runs inside the caller's delete-undo transaction, which must include
 * `tagAssignments`.
 */
export async function restoreAssignments(records: TagAssignmentRecord[]): Promise<void> {
   if (records.length === 0) return;
   await db.tagAssignments.bulkPut(records);
}

/**
 * Hard-reaps every assignment of one entity KIND (powers a full drawer clear, which
 * removes all drawer items). Ranges over the `[entityType+entityId]` index for the kind.
 */
export function reapAllAssignmentsOfKind(entityType: TaggableEntityType): Promise<number> {
   return db.tagAssignments
      .where('[entityType+entityId]')
      .between([entityType, Dexie.minKey], [entityType, Dexie.maxKey])
      .delete();
}

/** Deletes every tag and assignment row (powers "Reset app"). Tag images fall to the next GC sweep. */
export function clearAllTags(): Promise<void> {
   return db.transaction('rw', db.tags, db.tagAssignments, async () => {
      await db.tags.clear();
      await db.tagAssignments.clear();
   });
}
