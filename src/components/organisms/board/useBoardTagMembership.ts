// -- React Imports --
import { useEffect, useMemo, useState } from 'react';
import { useStore } from 'zustand';

// -- Store Imports --
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Tag Imports --
import { listAssignmentsForEntities } from '@/lib/tags/tagRepository';

// -- Type Imports --
import type { BoardStore } from '@/lib/stores/boardStore';

/*
 * Resolves, for one open board, the item -> tag membership and the filter's derived views over it. Every
 * board item id is joined to its `boardElement` tag ids in ONE bulk query, re-read when the item id SET
 * changes and on any tag write (assignment or definition), so no per-item subscription is needed. The filter
 * hides tags additively: an item carrying ANY hidden tag is excluded (faded or removed per the board's filter
 * mode). In hide mode a selected item that becomes hidden is deselected, so no floating toolbar is left over a
 * vanished element.
 */

/** Shared empty so an inactive filter never allocates. */
const EMPTY_EXCLUDED: ReadonlySet<string> = new Set<string>();

export interface BoardTagMembership {
   /** Tags actually applied to at least one item on this board, in no particular order. */
   inUseTagIds: ReadonlySet<string>;
   /** Item ids excluded because they carry a hidden tag; empty when nothing is hidden. */
   excludedIds: ReadonlySet<string>;
   /** How an excluded item renders: faded-but-interactive, or not rendered at all. */
   filterMode: 'dim' | 'hide';
}

export function useBoardTagMembership(store: BoardStore): BoardTagMembership {
   const items = useStore(store, (state) => state.items);
   const hiddenTagIds = useStore(store, (state) => state.tagFilterHiddenIds);
   const filterMode = useStore(store, (state) => state.tagFilterMode);
   const tagsRevision = useTagsStore((state) => state.revision);

   // The board's items joined to their tag ids. Rebuilt when the item id set changes and on any tag write.
   const [membership, setMembership] = useState<Map<string, Set<string>>>(() => new Map());

   const itemIds = useMemo(() => Object.keys(items), [items]);
   // A stable key so the bulk read re-runs only when the id SET changes, not on every item move.
   const idKey = itemIds.join(',');

   useEffect(() => {
      const ids = idKey ? idKey.split(',') : [];
      // No items: leave the stale map be (nothing reads it - the derived views loop over an empty id set).
      if (ids.length === 0) return;
      let cancelled = false;
      void listAssignmentsForEntities('boardElement', ids).then((rows) => {
         if (cancelled) return;
         const next = new Map<string, Set<string>>();
         for (const row of rows) {
            const bucket = next.get(row.entityId) ?? new Set<string>();
            bucket.add(row.tagId);
            next.set(row.entityId, bucket);
         }
         setMembership(next);
      });
      return () => { cancelled = true; };
   }, [idKey, tagsRevision]);

   // Tags applied to at least one CURRENT item (via itemIds, so a stale bucket never leaks a gone item's tag).
   const inUseTagIds = useMemo(() => {
      const ids = new Set<string>();
      for (const id of itemIds) {
         const bucket = membership.get(id);
         if (bucket) for (const tagId of bucket) ids.add(tagId);
      }
      return ids;
   }, [itemIds, membership]);

   const excludedIds = useMemo(() => {
      if (hiddenTagIds.length === 0) return EMPTY_EXCLUDED;
      const hidden = new Set(hiddenTagIds);
      const excluded = new Set<string>();
      for (const [id, tags] of membership) {
         for (const tagId of tags) {
            if (hidden.has(tagId)) { excluded.add(id); break; }
         }
      }
      return excluded;
   }, [membership, hiddenTagIds]);

   // Hide mode: a removed item must not keep a floating selection toolbar, so drop any selected item that
   // became hidden. Only the selection is touched - dim mode never deselects.
   useEffect(() => {
      if (filterMode !== 'hide' || excludedIds.size === 0) return;
      const { selectedIds, actions } = store.getState();
      for (const id of selectedIds) {
         if (excludedIds.has(id)) actions.deselectItem(id);
      }
   }, [store, filterMode, excludedIds]);

   return { inUseTagIds, excludedIds, filterMode };
}
