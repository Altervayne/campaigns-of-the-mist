// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { resolveInsertionSlot } from './insertionSlot';

/*
 * The insertion-indicator slot logic shared by the side panel and the Expanded Library, so both surfaces
 * render the reorder line/bar at the same place the drop lands. The boundary-to-index math lives in
 * dragFeedback (insertionIndexForBoundary); this covers the boundary-to-indicator mapping.
 */

const ids = ['a', 'b', 'c', 'd'];

describe('resolveInsertionSlot', () => {
   it('marks the row after the boundary mid-list (before)', () => {
      expect(resolveInsertionSlot(ids, { overId: 'c', side: 'before' }, 'a')).toEqual({ beforeId: 'c', atEnd: false });
   });

   it('marks the next row for an after-boundary mid-list', () => {
      // After c is the d slot; a is the dragged item, far enough away not to be a no-op.
      expect(resolveInsertionSlot(ids, { overId: 'c', side: 'after' }, 'a')).toEqual({ beforeId: 'd', atEnd: false });
   });

   it('marks the end when the slot is past the last item', () => {
      expect(resolveInsertionSlot(ids, { overId: 'd', side: 'after' }, 'a')).toEqual({ beforeId: null, atEnd: true });
   });

   it('suppresses the slot flush against the dragged item on the leading side', () => {
      // b is dragged; before b is its own slot -> no-op.
      expect(resolveInsertionSlot(ids, { overId: 'b', side: 'before' }, 'b')).toEqual({ beforeId: null, atEnd: false });
      // Just after the previous neighbour is the same slot -> no-op.
      expect(resolveInsertionSlot(ids, { overId: 'a', side: 'after' }, 'b')).toEqual({ beforeId: null, atEnd: false });
   });

   it('suppresses the slot flush against the dragged item on the trailing side', () => {
      // b is dragged; after b is its own trailing slot -> no-op.
      expect(resolveInsertionSlot(ids, { overId: 'b', side: 'after' }, 'b')).toEqual({ beforeId: null, atEnd: false });
      // Just before the next neighbour is the same slot -> no-op.
      expect(resolveInsertionSlot(ids, { overId: 'c', side: 'before' }, 'b')).toEqual({ beforeId: null, atEnd: false });
   });

   it('shows the slot with no active item (nothing to suppress)', () => {
      expect(resolveInsertionSlot(ids, { overId: 'b', side: 'before' }, null)).toEqual({ beforeId: 'b', atEnd: false });
   });

   it('empty slot when there is no boundary', () => {
      expect(resolveInsertionSlot(ids, null, 'a')).toEqual({ beforeId: null, atEnd: false });
   });

   it('empty slot when the over id has left the list', () => {
      expect(resolveInsertionSlot(ids, { overId: 'x', side: 'before' }, 'a')).toEqual({ beforeId: null, atEnd: false });
   });
});
