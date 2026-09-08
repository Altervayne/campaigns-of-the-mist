// -- Other Library Imports --
import { motion } from 'framer-motion';

/**
 * The item-reorder drop line: a 2px line marking the exact insertion boundary. It is a zero-height
 * sibling in the items flex column, and its negative vertical margin cancels the `gap-2` the flex row
 * adds for this extra child, so the static list never shifts when the line appears or moves between
 * slots - only the line itself relocates. (Coupled to the list's `gap-2`; keep `-my-1` in sync with it.)
 */
export function DrawerInsertionMarker() {
   return (
      <motion.div
         aria-hidden
         initial={{ opacity: 0 }}
         animate={{ opacity: 1 }}
         transition={{ duration: 0.12, ease: 'easeOut' }}
         className="relative -my-1 h-0"
      >
         <div className="absolute inset-x-1 top-0 h-0.5 -translate-y-1/2 rounded-full bg-primary" />
      </motion.div>
   );
}
