// -- Hook Imports --
import { useEntityTags } from '@/hooks/tags/useEntityTags';

// -- Component Imports --
import { TagChip } from '@/components/molecules/tags/TagChip';

/*
 * The applied-tag chip strip on a board portal: the target's drawer-item tags along the tile's bottom edge,
 * reactive via {@link useEntityTags} (a toggle / rename / soft-delete flows through with no re-fetch). Mounted
 * only once the portal's target resolves to a drawer item id, so the hook never queries an empty id. Clips at
 * the tile width and stays pointer-inert, so it never fights the portal's own move/select gesture.
 */
export function PortalTagChips({ drawerItemId }: { drawerItemId: string }) {
   const { tags } = useEntityTags('drawerItem', drawerItemId);
   if (tags.length === 0) return null;
   return (
      <div className="pointer-events-none absolute inset-x-1 bottom-1 flex flex-wrap gap-1 overflow-hidden">
         {tags.map((tag) => (
            <TagChip key={tag.id} tag={tag} size="sm" />
         ))}
      </div>
   );
}
