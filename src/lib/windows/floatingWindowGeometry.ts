/** A screen-space rectangle a floating window is kept inside of. */
export interface WindowBounds {
   left: number;
   top: number;
   width: number;
   height: number;
}

/**
 * Top-left for a window of `size` anchored at `anchor`, clamped so it sits fully inside `bounds` with `margin`
 * on every side. A window larger than the bounds pins to the top-left margin.
 */
export function seedWindowPosition(
   anchor: { x: number; y: number },
   size: { width: number; height: number },
   bounds: WindowBounds,
   margin: number,
): { left: number; top: number } {
   const minX = bounds.left + margin;
   const maxX = Math.max(minX, bounds.left + bounds.width - size.width - margin);
   const minY = bounds.top + margin;
   const maxY = Math.max(minY, bounds.top + bounds.height - size.height - margin);
   return {
      left: Math.min(Math.max(anchor.x, minX), maxX),
      top: Math.min(Math.max(anchor.y, minY), maxY),
   };
}
