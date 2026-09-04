/*
 * The ordered set of open map detail windows (POIs / regions). Front-most is the LAST element, matching the
 * store's `openIds` z-order convention: the renderer maps this array to windows and derives each window's
 * z-index from its position, so a bring-to-front is a move-to-end. Pure - no store, no React; the map store
 * holds one `openPlaces` array and drives it through these helpers.
 */

export type OpenPlaceKind = 'poi' | 'region';

export interface OpenPlace {
   kind: OpenPlaceKind;
   id: string;
}

/** The index of `kind`+`id` in the list, or -1 when absent. */
function indexOf(list: OpenPlace[], kind: OpenPlaceKind, id: string): number {
   return list.findIndex((place) => place.kind === kind && place.id === id);
}

/** Whether an exact place (kind + id) is in the open set. */
export function isOpen(list: OpenPlace[], kind: OpenPlaceKind, id: string): boolean {
   return indexOf(list, kind, id) !== -1;
}

/** Whether a window is open for the given element; the selection toolbar suppresses on this. */
export function hasOpenFor(list: OpenPlace[], kind: OpenPlaceKind, id: string): boolean {
   return isOpen(list, kind, id);
}

/** Moves `kind`+`id` to the front (last); same reference when absent or already front, so a no-op skips a render. */
export function moveToFront(list: OpenPlace[], kind: OpenPlaceKind, id: string): OpenPlace[] {
   const index = indexOf(list, kind, id);
   if (index === -1 || index === list.length - 1) return list;
   const next = list.slice();
   const [entry] = next.splice(index, 1);
   next.push(entry);
   return next;
}

/** Appends `place` when absent (new front), else moves it to front (same reference when already front). */
export function addOrFocus(list: OpenPlace[], place: OpenPlace): OpenPlace[] {
   if (indexOf(list, place.kind, place.id) === -1) return [...list, place];
   return moveToFront(list, place.kind, place.id);
}

/** Drops `kind`+`id` from the set; same reference when absent, so a no-op skips a render. */
export function remove(list: OpenPlace[], kind: OpenPlaceKind, id: string): OpenPlace[] {
   const index = indexOf(list, kind, id);
   if (index === -1) return list;
   return list.filter((_, i) => i !== index);
}
