// -- Icon Imports --
import type { LucideIcon } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

/**
 * The small kind square at the start of the title row. Cards take their own header tint: the card-type class
 * supplies the `--card-header-*` tokens it reads. Every other kind sits on the neutral muted surface.
 */
export function ElementWindowKindIcon({ icon: Icon, cardClassName }: { icon: LucideIcon; cardClassName?: string }) {
   return (
      <span
         aria-hidden
         className={cn(
            'flex size-5 shrink-0 items-center justify-center rounded-[4px]',
            cardClassName ? `${cardClassName} bg-card-header-bg text-card-header-fg` : 'bg-muted text-muted-foreground',
         )}
      >
         <Icon className="size-3" />
      </span>
   );
}
