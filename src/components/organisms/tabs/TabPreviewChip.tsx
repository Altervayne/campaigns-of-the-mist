// -- Icon Imports --
import { X } from 'lucide-react';

// -- Type Imports --
import type { ReactNode } from 'react';

/** The shared free-floating chip of a dragged tab: rounded on all four corners (the real tab is rounded-top only) with a shadow. */
export function TabPreviewChip({ icon, label }: { icon: ReactNode; label: string }) {
   return (
      <div className="flex h-full w-full items-center gap-1.5 overflow-hidden rounded-[10px] border border-border bg-background shadow-lg cursor-grabbing pr-1">
         {icon}
         <span className="min-w-0 flex-1 truncate py-2 text-sm font-medium text-foreground">{label}</span>
         <span aria-hidden className="shrink-0 rounded p-1 text-muted-foreground opacity-60">
            <X className="h-3.5 w-3.5" />
         </span>
      </div>
   );
}
