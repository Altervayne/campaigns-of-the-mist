// -- React Imports --
import { useEffect } from 'react';

// -- Store Imports --
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * The reactive, order-sorted active-tag library. Ensures the library is hydrated (idempotent) and
 * returns the live list for the manager, picker, and filter. The selector is the stable `tags`
 * reference, so consumers re-render only when the library changes.
 */
export function useActiveTags(): TagRecord[] {
   const tags = useTagsStore((state) => state.tags);
   const load = useTagsStore((state) => state.actions.load);

   useEffect(() => {
      void load();
   }, [load]);

   return tags;
}
