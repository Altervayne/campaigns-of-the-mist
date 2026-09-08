// -- Other Library Imports --
import { motion } from 'framer-motion';

/**
 * The grid reorder indicator: a thin vertical bar in the column gutter marking the insertion boundary.
 * `left` sits it before a cell, `right` after the last cell of a row. Absolutely positioned inside the
 * cell's `relative` wrapper and offset ~6px into the `gap-3` (12px) gutter, so it reads as centered
 * between tracks and never shifts the grid.
 */
export function DrawerGridInsertionBar({ side }: { side: 'left' | 'right' }) {
   return (
      <motion.div
         aria-hidden
         initial={{ opacity: 0 }}
         animate={{ opacity: 1 }}
         transition={{ duration: 0.12, ease: 'easeOut' }}
         className="pointer-events-none absolute inset-y-1 w-0.5 rounded-full bg-primary"
         style={side === 'left' ? { left: '-6px' } : { right: '-6px' }}
      />
   );
}
