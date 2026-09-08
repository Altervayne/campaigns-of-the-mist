// -- React Imports --
import type { ReactNode } from 'react';

// -- Other Library Imports --
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

// -- Utils Imports --
import { cn } from '@/lib/utils';

/*
 * Holds a placeholder in a reserved slot until `ready`, then crossfades to the real content: the placeholder
 * fades out while the children fade in over it, so nothing hard-pops. The caller reserves the slot height;
 * children mount only once ready, so a not-yet-ready reveal never runs their work early. Reduced motion swaps
 * instantly.
 */
export function CrossfadeReveal({
   ready,
   placeholder,
   children,
   className,
}: {
   ready: boolean;
   placeholder: ReactNode;
   children: ReactNode;
   className?: string;
}) {
   const reduceMotion = useReducedMotion() ?? false;
   const duration = reduceMotion ? 0 : 0.25;

   return (
      <div className={cn('relative', className)}>
         <AnimatePresence initial={false}>
            {!ready && (
               <motion.div
                  key="placeholder"
                  className="absolute inset-0 flex items-center"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration, ease: 'easeOut' }}
               >
                  {placeholder}
               </motion.div>
            )}
         </AnimatePresence>
         {ready && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration, ease: 'easeOut' }}>
               {children}
            </motion.div>
         )}
      </div>
   );
}
