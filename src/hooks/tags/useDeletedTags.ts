// -- React Imports --
import { useEffect } from 'react';

// -- Store Imports --
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * The reactive soft-deleted-tag list, most-recently-deleted first. Ensures the library is hydrated (idempotent)
 * and returns the live list for the manager's restore section. The selector is the stable `deletedTags`
 * reference, so consumers re-render only when the deleted set changes.
 */
export function useDeletedTags(): TagRecord[] {
   const deletedTags = useTagsStore((state) => state.deletedTags);
   const load = useTagsStore((state) => state.actions.load);

   useEffect(() => {
      void load();
   }, [load]);

   return deletedTags;
}
