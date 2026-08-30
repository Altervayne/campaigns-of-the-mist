// -- Component Imports --
import { TagChip } from './TagChip';

// -- Hook Imports --
import { useEntityTags } from '@/hooks/tags/useEntityTags';

// -- Type Imports --
import type { TaggableEntityType } from '@/lib/tags/tagRecords';

/*
 * The read-only applied-tag chip row for a List-view drawer row. Reactive via {@link useEntityTags}, so a
 * toggle / rename / soft-delete flows through with no re-fetch. Renders nothing when the entity has no tags,
 * so an untagged row stays single-line; a tagged one grows to show its chips, indented under the name (past
 * the leading glyph). Apply happens from the row's "..." menu, so this row carries no "+".
 */
export function DrawerListTagRow({ entityType, entityId }: { entityType: TaggableEntityType; entityId: string }) {
   const { tags } = useEntityTags(entityType, entityId);

   if (tags.length === 0) return null;

   return (
      <div className="flex flex-wrap items-center gap-1 pl-9">
         {tags.map((tag) => (
            <TagChip key={tag.id} tag={tag} size="sm" />
         ))}
      </div>
   );
}
