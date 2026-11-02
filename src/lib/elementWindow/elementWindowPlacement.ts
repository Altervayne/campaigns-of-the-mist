// -- Package Imports --
import { computeAnchoredPosition } from 'react-pop-a-window';

// -- Type Imports --
import type { ElementWindowAnchor } from '@/lib/stores/elementWindowStore';

/** Z-index of the first element window; the band stays above board and map windows and below dialogs (z-50). */
export const ELEMENT_WINDOW_Z_BASE = 45;

/** Step a new window takes past an open window sitting where it would land, so it never hides one exactly. */
export const ELEMENT_WINDOW_CASCADE_PX = 24;

/** Where a window opens when nothing anchors it, before any cascade step. */
export const ELEMENT_WINDOW_ORIGIN = { x: 120, y: 88 } as const;

const PLACEMENT_MARGIN = 16;
const MAX_CASCADE_STEPS = 10;

function isTaken(point: { x: number; y: number }, occupied: ReadonlyArray<{ x: number; y: number }>): boolean {
   const tolerance = ELEMENT_WINDOW_CASCADE_PX / 2;
   return occupied.some((other) => Math.abs(other.x - point.x) < tolerance && Math.abs(other.y - point.y) < tolerance);
}

/**
 * Screen position for a new window: beside its anchor when one is known (the invoking row, card or chip),
 * else a fixed workspace origin. It then steps down-right while an open window's top-left (`occupied`) already
 * sits there. The adapter clamps the result to the viewport.
 */
export function placeElementWindow(
   anchor: ElementWindowAnchor | null,
   size: { width: number; height: number },
   occupied: ReadonlyArray<{ x: number; y: number }>,
   viewport: { width: number; height: number },
): { x: number; y: number } {
   let point: { x: number; y: number } = { ...ELEMENT_WINDOW_ORIGIN };
   if (anchor) {
      // The helper reads only left / right / top / width / height, which the anchor carries.
      const beside = computeAnchoredPosition(
         anchor as DOMRect,
         size,
         { left: 0, top: 0, width: viewport.width, height: viewport.height },
         { margin: PLACEMENT_MARGIN },
      );
      point = { x: beside.left, y: beside.top };
   }
   for (let step = 0; step < MAX_CASCADE_STEPS && isTaken(point, occupied); step++) {
      point = { x: point.x + ELEMENT_WINDOW_CASCADE_PX, y: point.y + ELEMENT_WINDOW_CASCADE_PX };
   }
   return point;
}
