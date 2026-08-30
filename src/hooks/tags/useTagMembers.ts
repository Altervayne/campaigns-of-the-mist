// -- React Imports --
import { useEffect, useMemo, useState } from 'react';

// -- Store Imports --
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Data Layer Imports --
import { listMembers } from '@/lib/tags/tagRepository';
import { getItemSummariesByIds } from '@/lib/drawer/drawerRepository';

// -- Type Imports --
import type { DrawerItemSummary } from '@/lib/drawer/drawerRepository';

/*
 * The MEMBERS-side view of one tag: the drawer items it is applied to, resolved reactively. Re-reads
 * whenever the tag write revision advances, so an assign / unassign from the member picker (or anywhere)
 * flows through without a manual refresh. v1 covers drawer items only.
 */
export interface TagMembers {
   /** The tag's drawer-item members, sorted by name. */
   members: DrawerItemSummary[];
   /** Member ids as a set, for a picker's applied check. */
   memberIds: Set<string>;
   /** True while the first (or a re-triggered) resolve is in flight. */
   loading: boolean;
}

export function useTagMembers(tagId: string): TagMembers {
   const revision = useTagsStore((state) => state.revision);
   const [members, setMembers] = useState<DrawerItemSummary[]>([]);
   const [loading, setLoading] = useState(true);

   useEffect(() => {
      let cancelled = false;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- flag loading before the members resolve awaits
      setLoading(true);
      void (async () => {
         const rows = await listMembers(tagId, 'drawerItem');
         const summaries = await getItemSummariesByIds(rows.map((row) => row.entityId));
         summaries.sort((a, b) => a.name.localeCompare(b.name));
         if (!cancelled) {
            setMembers(summaries);
            setLoading(false);
         }
      })();
      return () => { cancelled = true; };
   }, [tagId, revision]);

   const memberIds = useMemo(() => new Set(members.map((member) => member.id)), [members]);

   return { members, memberIds, loading };
}
