// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Utils Imports --
import { cn } from '@/lib/utils';

/**
 * The item-reorder drop line: a 2px line marking the exact insertion boundary. It is a zero-height
 * sibling in the items flex column, and its negative vertical margin cancels the flex gap this extra
 * child adds, so the static list never shifts when the line appears or moves between slots - only the
 * line itself relocates. The default `-my-1` matches the side panel's `gap-2`; pass `className` (e.g.
 * `-my-0.5`) to match a tighter list such as the compact `gap-1`.
 */
export function DrawerInsertionMarker({ className }: { className?: string }) {
   return (
      <motion.div
         aria-hidden
         initial={{ opacity: 0 }}
         animate={{ opacity: 1 }}
         transition={{ duration: 0.12, ease: 'easeOut' }}
         className={cn('relative -my-1 h-0', className)}
      >
         <div className="absolute inset-x-1 top-0 h-0.5 -translate-y-1/2 rounded-full bg-primary" />
      </motion.div>
   );
}
