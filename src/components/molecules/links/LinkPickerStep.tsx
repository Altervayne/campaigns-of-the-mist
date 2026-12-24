// -- Icon Imports --
import { ChevronLeft } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { ReactNode } from 'react';

/** The frame of a step that replaces the picker's list: its title, which goes back, above its own rows. */
export function LinkPickerStep({ title, fill, onBack, children }: { title: string; fill?: boolean; onBack: () => void; children: ReactNode }) {
   return (
      <div className={cn('flex flex-col', fill && 'min-h-0 flex-1')}>
         <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-full shrink-0 items-center gap-2 border-b border-border px-3 text-sm text-popover-foreground outline-none hover:text-accent-foreground"
         >
            <ChevronLeft className="h-4 w-4 shrink-0" />
            <span className="truncate font-medium">{title}</span>
         </button>
         {children}
      </div>
   );
}
