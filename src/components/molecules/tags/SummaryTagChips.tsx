// -- React Imports --
import { useMemo } from 'react';

// -- Component Imports --
import { TagChip } from './TagChip';

// -- Hook Imports --
import { useActiveTags } from '@/hooks/tags/useActiveTags';

/*
 * The applied-tag chip row for a search-result List row, sourced from the summary's `tagIds` and the
 * in-memory library, so it renders with no per-row DB read. Intersects the ids with the active library, so
 * a soft-deleted tag drops out; renders nothing when none remain, keeping an untagged row single-line.
 * Mirrors {@link DrawerListTagRow}'s look (indented under the name, small chips).
 */
export function SummaryTagChips({ tagIds }: { tagIds: string[] }) {
   const library = useActiveTags();
   const tags = useMemo(() => library.filter((tag) => tagIds.includes(tag.id)), [library, tagIds]);

   if (tags.length === 0) return null;

   return (
      <div className="flex flex-wrap items-center gap-1 pl-9">
         {tags.map((tag) => (
            <TagChip key={tag.id} tag={tag} size="sm" />
         ))}
      </div>
   );
}
