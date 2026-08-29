// -- React Imports --
import { useCallback, useEffect, useMemo } from 'react';

// -- Store Imports --
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Type Imports --
import type { TagRecord, TaggableEntityType } from '@/lib/tags/tagRecords';

/*
 * The APPLY-side controller for one entity: its applied active tags plus the mutators. Hydrates the
 * library and the entity's cache on mount, and returns the tags reactively - a chip list derived by
 * intersecting the entity's cached ids with the live library, so a rename / reorder / soft-delete in
 * the library flows through here without a re-fetch.
 */

export interface EntityTagsController {
   /** The entity's applied active tags, in library order. */
   tags: TagRecord[];
   /** Applies or removes a tag by its current membership. */
   toggle: (tagId: string) => Promise<void>;
   /** Applies a tag. */
   assign: (tagId: string) => Promise<void>;
   /** Removes a tag. */
   unassign: (tagId: string) => Promise<void>;
}

/** Stable empty result for an entity with no applied (or not-yet-loaded) tags. */
const NO_TAGS: TagRecord[] = [];

export function useEntityTags(entityType: TaggableEntityType, entityId: string): EntityTagsController {
   const key = `${entityType}:${entityId}`;
   const library = useTagsStore((state) => state.tags);
   const appliedIds = useTagsStore((state) => state.entityTagCache[key]);
   const actions = useTagsStore((state) => state.actions);

   useEffect(() => {
      void actions.load();
      void actions.loadEntityTags(entityType, entityId);
   }, [actions, entityType, entityId]);

   const tags = useMemo(() => {
      if (!appliedIds || appliedIds.length === 0) return NO_TAGS;
      const applied = new Set(appliedIds);
      return library.filter((tag) => applied.has(tag.id));
   }, [appliedIds, library]);

   const toggle = useCallback((tagId: string) => actions.toggle(entityType, entityId, tagId), [actions, entityType, entityId]);
   const assign = useCallback((tagId: string) => actions.assign(entityType, entityId, tagId), [actions, entityType, entityId]);
   const unassign = useCallback((tagId: string) => actions.unassign(entityType, entityId, tagId), [actions, entityType, entityId]);

   return { tags, toggle, assign, unassign };
}
