// -- React Imports --
import { useCallback, useMemo, useState } from 'react';

// -- Tag Logic Imports --
import { emptyTagFilter, withExcludeToggled, withIncludeToggled, withMode } from '@/lib/tags/tagFilter';

// -- Type Imports --
import type { TagFilter } from '@/lib/tags/tagFilter';

/*
 * A local FILTER-state container: holds one {@link TagFilter} plus its setters, with no DB or store
 * dependency. Consumer-agnostic - the drawer and Maps each own an instance and feed it to the shared
 * pure matcher / resolver. The two lanes stay mutually exclusive: toggling a tag into one drops it
 * from the other, so a tag is never both required and forbidden.
 */

export interface TagFilterController {
   filter: TagFilter;
   /** Toggles a tag in the include lane (removing it from exclude). */
   toggleInclude: (tagId: string) => void;
   /** Toggles a tag in the exclude lane (removing it from include). */
   toggleExclude: (tagId: string) => void;
   /** Sets how the include lane combines. */
   setMode: (mode: TagFilter['mode']) => void;
   /** Resets to an inert filter. */
   clear: () => void;
}

export function useTagFilter(initial?: TagFilter): TagFilterController {
   const [filter, setFilter] = useState<TagFilter>(() => initial ?? emptyTagFilter());

   const toggleInclude = useCallback((tagId: string) => {
      setFilter((current) => withIncludeToggled(current, tagId));
   }, []);

   const toggleExclude = useCallback((tagId: string) => {
      setFilter((current) => withExcludeToggled(current, tagId));
   }, []);

   const setMode = useCallback((mode: TagFilter['mode']) => {
      setFilter((current) => withMode(current, mode));
   }, []);

   const clear = useCallback(() => setFilter(emptyTagFilter()), []);

   return useMemo(
      () => ({ filter, toggleInclude, toggleExclude, setMode, clear }),
      [filter, toggleInclude, toggleExclude, setMode, clear],
   );
}
