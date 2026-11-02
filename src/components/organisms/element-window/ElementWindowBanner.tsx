// -- Icon Imports --
import type { LucideIcon } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

/** A full-width notice under the owner row: a bold title and an optional muted aside on the right. */
export function ElementWindowBanner({
   icon: Icon,
   title,
   aside,
   tone = 'neutral',
}: {
   icon: LucideIcon;
   title: string;
   aside?: string;
   tone?: 'neutral' | 'destructive';
}) {
   const destructive = tone === 'destructive';

   return (
      <div
         className={cn(
            'flex shrink-0 items-center gap-2 border-b border-border px-2 py-[5px] text-xs text-foreground',
            destructive ? 'bg-[color-mix(in_oklab,var(--destructive)_14%,var(--popover))]' : 'bg-muted',
         )}
      >
         <Icon className={cn('size-[13px] shrink-0', destructive && 'text-destructive')} aria-hidden />
         <b className="font-bold">{title}</b>
         {aside && <span className="ml-auto text-muted-foreground">{aside}</span>}
      </div>
   );
}
