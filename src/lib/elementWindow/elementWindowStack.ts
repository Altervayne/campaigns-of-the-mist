/*
 * The ordered set of open element windows. Front-most is the LAST element, so the renderer derives each
 * window's z-index from its position and a bring-to-front is a move-to-end. Pure - no store, no React; the
 * element window store holds one array and drives it through these helpers. Mirrors `maps/mapOpenPlaces.ts`.
 */

/** The fields the helpers need; the store's entries carry more. */
export interface StackEntry {
   key: string;
   /** Monotonic open order; the eviction order, independent of later focus moves. */
   openedAt: number;
}

/** Most element windows open at once. */
export const ELEMENT_WINDOW_CAP = 5;

function indexOfKey(list: StackEntry[], key: string): number {
   return list.findIndex((entry) => entry.key === key);
}

/** Moves `key` to the front (last); same reference when absent or already front, so a no-op skips a render. */
export function moveToFront<T extends StackEntry>(list: T[], key: string): T[] {
   const index = indexOfKey(list, key);
   if (index === -1 || index === list.length - 1) return list;
   const next = list.slice();
   const [entry] = next.splice(index, 1);
   next.push(entry);
   return next;
}

export interface AddOrFocusResult<T extends StackEntry> {
   list: T[];
   /** The entry pushed out to stay within the cap, or null. */
   evicted: T | null;
}

/**
 * Appends `entry` when its key is absent (new front), else moves the existing one to front. A new entry past
 * `cap` evicts the oldest-opened entry that is neither `protectedKey` nor the new one. With no eligible
 * entry nothing is evicted. A focus of an existing entry never evicts and keeps the reference when already front.
 */
export function addOrFocus<T extends StackEntry>(
   list: T[],
   entry: T,
   cap: number,
   protectedKey: string | null,
): AddOrFocusResult<T> {
   if (indexOfKey(list, entry.key) !== -1) return { list: moveToFront(list, entry.key), evicted: null };

   let evicted: T | null = null;
   if (list.length >= cap) {
      for (const candidate of list) {
         if (candidate.key === protectedKey) continue;
         if (!evicted || candidate.openedAt < evicted.openedAt) evicted = candidate;
      }
   }
   const kept = evicted ? list.filter((other) => other !== evicted) : list;
   return { list: [...kept, entry], evicted };
}

/** Drops `key`; same reference when absent, so a no-op skips a render. */
export function remove<T extends StackEntry>(list: T[], key: string): T[] {
   const index = indexOfKey(list, key);
   if (index === -1) return list;
   return list.filter((_, i) => i !== index);
}

export interface RemoveWhereResult<T extends StackEntry> {
   list: T[];
   /** Exactly the entries dropped, in stack order. */
   removed: T[];
}

/** Drops every entry matching `predicate`; the same list reference when none match. */
export function removeWhere<T extends StackEntry>(list: T[], predicate: (entry: T) => boolean): RemoveWhereResult<T> {
   const removed = list.filter(predicate);
   if (removed.length === 0) return { list, removed };
   return { list: list.filter((entry) => !predicate(entry)), removed };
}
