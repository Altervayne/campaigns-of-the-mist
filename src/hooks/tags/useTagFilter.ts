// -- React Imports --
import { useCallback, useMemo, useState } from 'react';

// -- Tag Logic Imports --
import { emptyTagFilter } from '@/lib/tags/tagFilter';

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

/** Adds or removes `id` in `list` (add appends, keeping declared order). */
function toggleMember(list: string[], id: string): string[] {
   return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

export function useTagFilter(initial?: TagFilter): TagFilterController {
   const [filter, setFilter] = useState<TagFilter>(() => initial ?? emptyTagFilter());

   const toggleInclude = useCallback((tagId: string) => {
      setFilter((current) => ({
         ...current,
         include: toggleMember(current.include, tagId),
         exclude: current.exclude.filter((entry) => entry !== tagId),
      }));
   }, []);

   const toggleExclude = useCallback((tagId: string) => {
      setFilter((current) => ({
         ...current,
         exclude: toggleMember(current.exclude, tagId),
         include: current.include.filter((entry) => entry !== tagId),
      }));
   }, []);

   const setMode = useCallback((mode: TagFilter['mode']) => {
      setFilter((current) => ({ ...current, mode }));
   }, []);

   const clear = useCallback(() => setFilter(emptyTagFilter()), []);

   return useMemo(
      () => ({ filter, toggleInclude, toggleExclude, setMode, clear }),
      [filter, toggleInclude, toggleExclude, setMode, clear],
   );
}
