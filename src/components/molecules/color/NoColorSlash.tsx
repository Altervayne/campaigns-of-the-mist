// -- Utils Imports --
import { cn } from '@/lib/utils';

/*
 * The universal "no colour" glyph for a swatch trigger with nothing set: a neutral fill crossed by a
 * diagonal slash, so an unset swatch reads as empty-but-present instead of vanishing. Fills its parent
 * (which must be positioned) and inherits its corner radius; pointer-transparent so the trigger stays clickable.
 */
export function NoColorSlash({ className }: { className?: string }) {
   return (
      <span
         aria-hidden
         className={cn('pointer-events-none absolute inset-0 bg-muted', className)}
         style={{ borderRadius: 'inherit', backgroundImage: 'linear-gradient(to top right, transparent calc(50% - 1px), var(--muted-foreground) calc(50% - 1px), var(--muted-foreground) calc(50% + 1px), transparent calc(50% + 1px))' }}
      />
   );
}
