// -- Other Library Imports --
import { create } from 'zustand';
import { arrayMove } from '@dnd-kit/sortable';

// -- Tag Data Layer Imports --
import {
   assignTag,
   createTag,
   getTagsForEntity,
   listActiveTags,
   listDeletedTags,
   mergeTags,
   purgeTag,
   reorderTag,
   restoreTag,
   softDeleteTag,
   unassignTag,
   updateTag,
} from '@/lib/tags/tagRepository';
import { generateKeyBetween } from '@/lib/tags/fractionalIndex';

// -- Type Imports --
import type { CreateTagInput, UpdateTagChanges } from '@/lib/tags/tagRepository';
import type { TagRecord, TaggableEntityType } from '@/lib/tags/tagRecords';

/*
 * The React-facing view of the tag library, fronting the Dexie `tagRepository`. A module-level
 * singleton (one global library), it holds the order-sorted ACTIVE tags plus a per-entity cache of
 * applied tag ids. The repository stays the sole writer: each action calls it, then re-reads the
 * affected slice so the in-memory view matches persisted truth (the drawer store's mutate-then-reload
 * discipline).
 *
 * The library list feeds the FILTER side's UI; the cache feeds the APPLY side. Assignments are
 * numerous, so they are not held wholesale - the cache is populated per entity on demand. The FILTER
 * side queries the repo at query time (in the drawer's search layer), never this cache.
 */

/** Cache key for one entity's applied-tag id list. */
function entityKey(entityType: TaggableEntityType, entityId: string): string {
   return `${entityType}:${entityId}`;
}

export interface TagsState {
   /** Active tags, order-sorted (the manager, picker, and filter read this). */
   tags: TagRecord[];
   /** Soft-deleted tags, most-recently-deleted first (the manager's restore section reads this). */
   deletedTags: TagRecord[];
   /** True once the first library load has settled; gates the idempotent first-use load. */
   loaded: boolean;
   /** True while the library load is in flight. */
   isLoading: boolean;
   /** Applied-tag ids per entity, keyed `entityType:entityId`; the APPLY side's on-demand cache. */
   entityTagCache: Record<string, string[]>;
   /** Bumped by every tag WRITE (definition or assignment), never by a read; lets dependent views (the drawer
    *  search) re-run when tags change. */
   revision: number;
   actions: {
      /** Reads the library into memory once; a no-op after the first successful load or while one runs. */
      load: () => Promise<void>;
      /** Re-reads the library (active + soft-deleted) into memory, for a write made outside the store (a
       *  tag-portability import creates/re-links tags through the repository). */
      reload: () => Promise<void>;
      /** Creates a tag, reconciles the list, and returns the new record. */
      create: (input: CreateTagInput) => Promise<TagRecord>;
      /** Edits a tag's appearance, then reconciles the list. */
      update: (id: string, changes: UpdateTagChanges) => Promise<void>;
      /** Soft-deletes a tag (assignments survive), then reconciles the list. */
      softDelete: (id: string) => Promise<void>;
      /** Restores a soft-deleted tag, then reconciles the list. */
      restore: (id: string) => Promise<void>;
      /** Hard-deletes a tag and its assignments, then reconciles the list. */
      purge: (id: string) => Promise<void>;
      /** Collapses losers into the survivor (memberships re-pointed + deduped, losers purged), then reconciles. */
      merge: (survivorId: string, loserIds: string[]) => Promise<void>;
      /** Moves the active tag at `oldIndex` to `newIndex`, rewriting only its fractional order key. */
      reorder: (oldIndex: number, newIndex: number) => Promise<void>;
      /** Populates the cache with an entity's applied active-tag ids (order-sorted). */
      loadEntityTags: (entityType: TaggableEntityType, entityId: string) => Promise<void>;
      /** The cached applied-tag ids for an entity, or `[]` when not yet loaded. */
      getEntityTagIds: (entityType: TaggableEntityType, entityId: string) => string[];
      /** Applies a tag to an entity, then refreshes its cache entry. */
      assign: (entityType: TaggableEntityType, entityId: string, tagId: string) => Promise<void>;
      /** Removes a tag from an entity, then refreshes its cache entry. */
      unassign: (entityType: TaggableEntityType, entityId: string, tagId: string) => Promise<void>;
      /** Applies or removes a tag on an entity by its current cached membership, then refreshes the cache. */
      toggle: (entityType: TaggableEntityType, entityId: string, tagId: string) => Promise<void>;
   };
}

export const useTagsStore = create<TagsState>()((set, get) => {
   /** Re-reads both the active library and the soft-deleted list into memory, so each matches persisted truth. */
   const reconcile = async (): Promise<void> => {
      const [active, deleted] = await Promise.all([listActiveTags(), listDeletedTags()]);
      set({ tags: active, deletedTags: deleted });
   };

   /** Advances the write revision so dependent views re-run; called after each successful mutation. */
   const bumpRevision = (): void => set((state) => ({ revision: state.revision + 1 }));

   /** Re-reads one entity's applied active-tag ids into the cache. */
   const reconcileEntity = async (entityType: TaggableEntityType, entityId: string): Promise<void> => {
      const applied = await getTagsForEntity(entityType, entityId);
      set((state) => ({
         entityTagCache: { ...state.entityTagCache, [entityKey(entityType, entityId)]: applied.map((tag) => tag.id) },
      }));
   };

   return {
      tags: [],
      deletedTags: [],
      loaded: false,
      isLoading: false,
      entityTagCache: {},
      revision: 0,
      actions: {
         load: async () => {
            if (get().loaded || get().isLoading) return;
            set({ isLoading: true });
            try {
               const [active, deleted] = await Promise.all([listActiveTags(), listDeletedTags()]);
               set({ tags: active, deletedTags: deleted, loaded: true });
            } finally {
               set({ isLoading: false });
            }
         },
         reload: async () => {
            await reconcile();
            set({ loaded: true });
            bumpRevision();
         },
         create: async (input) => {
            const record = await createTag(input);
            await reconcile();
            bumpRevision();
            return record;
         },
         update: async (id, changes) => {
            await updateTag(id, changes);
            await reconcile();
            bumpRevision();
         },
         softDelete: async (id) => {
            await softDeleteTag(id);
            await reconcile();
            bumpRevision();
         },
         restore: async (id) => {
            await restoreTag(id);
            await reconcile();
            bumpRevision();
         },
         purge: async (id) => {
            await purgeTag(id);
            await reconcile();
            bumpRevision();
         },
         merge: async (survivorId, loserIds) => {
            await mergeTags(survivorId, loserIds);
            await reconcile();
            bumpRevision();
         },
         reorder: async (oldIndex, newIndex) => {
            const tags = get().tags;
            if (oldIndex < 0 || oldIndex >= tags.length || newIndex < 0 || newIndex >= tags.length) return;
            // Place the tag at its destination, then key it strictly between its new neighbors so only it is rewritten.
            const ordered = arrayMove([...tags], oldIndex, newIndex);
            const before = ordered[newIndex - 1]?.order ?? null;
            const after = ordered[newIndex + 1]?.order ?? null;
            await reorderTag(ordered[newIndex].id, generateKeyBetween(before, after));
            await reconcile();
            bumpRevision();
         },
         loadEntityTags: async (entityType, entityId) => {
            await reconcileEntity(entityType, entityId);
         },
         getEntityTagIds: (entityType, entityId) => get().entityTagCache[entityKey(entityType, entityId)] ?? [],
         assign: async (entityType, entityId, tagId) => {
            await assignTag(entityType, entityId, tagId);
            await reconcileEntity(entityType, entityId);
            bumpRevision();
         },
         unassign: async (entityType, entityId, tagId) => {
            await unassignTag(entityType, entityId, tagId);
            await reconcileEntity(entityType, entityId);
            bumpRevision();
         },
         toggle: async (entityType, entityId, tagId) => {
            // Delegate so the assign/unassign reconcile + revision bump apply.
            const applied = get().entityTagCache[entityKey(entityType, entityId)] ?? [];
            if (applied.includes(tagId)) {
               await get().actions.unassign(entityType, entityId, tagId);
            } else {
               await get().actions.assign(entityType, entityId, tagId);
            }
         },
      },
   };
});

/** Selector for the tag action bag (stable reference). */
export const useTagActions = () => useTagsStore((state) => state.actions);
