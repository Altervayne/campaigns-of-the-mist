// -- Type Imports --
import type { SortableInsertionBoundary } from '@/lib/utils/dragFeedback';

/**
 * Where the reorder insertion indicator renders within an ordered list: `beforeId` is the item to draw the
 * indicator ahead of, `atEnd` draws it after the last item. Exactly one is meaningful at a time; both are
 * empty when there is no indicator to show.
 */
export interface InsertionSlot {
   beforeId: string | null;
   atEnd: boolean;
}

/**
 * Resolves an insertion boundary to the indicator's slot against the current sibling order. The slot flush
 * against the dragged item is suppressed (dropping there is a no-op), so the indicator never hugs the faded
 * source. Returns an empty slot when there is no boundary or the over id has left the list.
 *
 * @param orderedIds - The current sibling ids in order.
 * @param boundary - The resolved insertion boundary, or null.
 * @param activeId - The dragged item's id, or null.
 * @returns The slot the indicator renders at.
 */
export function resolveInsertionSlot(
   orderedIds: string[],
   boundary: SortableInsertionBoundary | null,
   activeId: string | null,
): InsertionSlot {
   if (!boundary) return { beforeId: null, atEnd: false };
   const baseIndex = orderedIds.indexOf(boundary.overId);
   if (baseIndex === -1) return { beforeId: null, atEnd: false };
   const slot = boundary.side === 'before' ? baseIndex : baseIndex + 1;
   const activeIndex = activeId != null ? orderedIds.indexOf(activeId) : -1;
   const isNoOp = activeIndex !== -1 && (slot === activeIndex || slot === activeIndex + 1);
   if (isNoOp) return { beforeId: null, atEnd: false };
   if (slot >= orderedIds.length) return { beforeId: null, atEnd: true };
   return { beforeId: orderedIds[slot], atEnd: false };
}
