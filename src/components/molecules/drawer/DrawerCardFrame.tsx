// -- React Imports --
import type { ReactNode, Ref } from 'react';

// -- Other Library Imports --
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Component Imports --
import { FitToBox } from '@/components/molecules/drawer/FitToBox';

/*
 * The shared shell for every drawer item card: a fixed 4:3 stage wearing the type's own surface palette,
 * the name row, then the meta row. The live preview, the search skeleton, and the loaded search card all
 * build on this, so the footprint and chrome stay identical - one place to keep them from drifting.
 *
 * `children` is the per-type preview, fit into the stage by FitToBox: `cover` for portrait/square content
 * (fills the width, bleeds off the faded bottom), `contain` for landscape content (centered as its own
 * canvas). The shell stays app-token chrome; the stage bg and the optional `accentBar` spine are the only
 * seams that carry type identity.
 */
export function DrawerCardFrame({
   stageClassName,
   fit,
   allowUpscale,
   name,
   meta,
   accentBar,
   stageOverlay,
   headerAction,
   headerActionLeft = false,
   footer,
   rootRef,
   loading = false,
   placeholder,
   children,
}: {
   stageClassName?: string;
   fit: 'cover' | 'contain';
   allowUpscale?: boolean;
   name: ReactNode;
   meta?: ReactNode;
   accentBar?: string;
   // Chrome painted over the stage at native size, ABOVE the scaled FitToBox content (e.g. a PDF's metadata
   // chips), so it stays legible however small the card scales. Positions itself against the stage box.
   stageOverlay?: ReactNode;
   headerAction?: ReactNode;
   headerActionLeft?: boolean;
   // Rendered below the meta row (e.g. the tag chip row); self-hiding content contributes no chrome.
   footer?: ReactNode;
   // Attaches to the card root, so a lazy caller can observe the frame's own node without an extra wrapper.
   rootRef?: Ref<HTMLDivElement>;
   // While loading, the content is faded to 0 and the `placeholder` overlays the stage; clearing it crossfades
   // the content in as the placeholder fades out. The content still occupies the stage (and loads its images)
   // under the fade. Omit both for the immediate, placeholder-less shell (search cards, drag overlay).
   loading?: boolean;
   placeholder?: ReactNode;
   children: ReactNode;
}) {
   const reduceMotion = useReducedMotion() ?? false;
   const duration = reduceMotion ? 0 : 0.25;

   return (
      <div ref={rootRef} className={cn('flex flex-col gap-2 rounded-lg border border-border bg-card p-2 shadow-sm transition-[transform,box-shadow] hover:shadow-md motion-safe:hover:-translate-y-px', accentBar && 'relative overflow-hidden')}>
         {/* A thin identity spine over the left padding, behind the content, full height. */}
         {accentBar && <span aria-hidden className={cn('absolute inset-y-0 left-0 w-[3px]', accentBar)} />}
         <div className={cn('relative aspect-[4/3] w-full overflow-hidden rounded-md', stageClassName)}>
            <motion.div className="h-full w-full" initial={false} animate={{ opacity: loading ? 0 : 1 }} transition={{ duration, ease: 'easeOut' }}>
               <FitToBox fit={fit} allowUpscale={allowUpscale} className="pointer-events-none h-full w-full">
                  {children}
               </FitToBox>
            </motion.div>
            {/* Placeholder overlay on the stage (never through FitToBox, so it is not scaled), centered and
                faded out once loading clears. */}
            <AnimatePresence>
               {loading && placeholder && (
                  <motion.div
                     key="placeholder"
                     className="absolute inset-0 flex items-center justify-center"
                     initial={{ opacity: 1 }}
                     animate={{ opacity: 1 }}
                     exit={{ opacity: 0 }}
                     transition={{ duration, ease: 'easeOut' }}
                  >
                     {placeholder}
                  </motion.div>
               )}
            </AnimatePresence>
            {stageOverlay}
         </div>

         <div className={cn('flex items-center gap-2', headerActionLeft && 'flex-row-reverse')}>
            <p className="min-w-0 flex-1 truncate px-1 text-sm font-semibold">{name}</p>
            {headerAction}
         </div>

         {/* Meta: app-themed muted chrome; the caller composes the type glyph + game glyph + date. */}
         {meta ? <div className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">{meta}</div> : null}

         {footer}
      </div>
   );
}
