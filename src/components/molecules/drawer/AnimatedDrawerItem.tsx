// -- React Imports --
import { useState, type ReactNode } from 'react';

// -- Other Library Imports --
import { motion, useReducedMotion } from 'framer-motion';

/*
 * Enter/exit choreography for a single drawer item, driven by the parent's AnimatePresence. Only add and
 * delete animate: items keep stable keys across a reorder, so AnimatePresence runs nothing then, and a
 * folder change remounts the keyed list (initial={false}) so navigation stays instant.
 *
 * `collapse` (lists): height 0<->auto + fade, so a row grows in / collapses out without shifting siblings.
 * `fade` (grid): opacity + slight scale, since a grid track can't collapse without reflowing its neighbors.
 */
export function AnimatedDrawerItem({
   children,
   mode = 'collapse',
   className,
}: {
   children: ReactNode;
   mode?: 'collapse' | 'fade';
   className?: string;
}) {
   const reduceMotion = useReducedMotion() ?? false;

   // Clip overflow ONLY while the height animates, so a resting card's hover-lift + shadow are never
   // cropped. Initial false is intentional: under the parent's initial={false}, first-render items run no
   // animation, so no start/complete fires and they stay overflow-visible.
   const [clip, setClip] = useState(false);

   // Reduced motion: a plain div, so mount/unmount is instant (AnimatePresence removes it at once - no exit).
   if (reduceMotion) {
      return <div className={className}>{children}</div>;
   }

   if (mode === 'fade') {
      return (
         <motion.div
            className={className}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
         >
            {children}
         </motion.div>
      );
   }

   return (
      <motion.div
         className={className}
         initial={{ height: 0, opacity: 0 }}
         animate={{ height: 'auto', opacity: 1 }}
         exit={{ height: 0, opacity: 0 }}
         transition={{ duration: 0.16, ease: 'easeOut' }}
         onAnimationStart={() => setClip(true)}
         onAnimationComplete={() => setClip(false)}
         style={{ overflow: clip ? 'hidden' : 'visible' }}
      >
         {children}
      </motion.div>
   );
}
