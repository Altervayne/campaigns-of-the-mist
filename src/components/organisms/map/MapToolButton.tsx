// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Utils Imports --
import { cn } from '@/lib/utils';

/** A top-level tool in the map's main bar: pressed when active. With a `label` it reads icon + text (Select);
    without one it is a square icon button (the creation tools, whose glyphs are self-evident + whose click
    opens the detail sub-bar). `title` is the hover tooltip and the a11y label either way. Chrome is app tokens only. */
export function MapToolButton({ active, title, label, onClick, children }: { active: boolean; title: string; label?: string; onClick: () => void; children: React.ReactNode }) {
   return (
      <Tooltip>
         <TooltipTrigger asChild>
            <button
               type="button"
               onClick={onClick}
               aria-label={title}
               aria-pressed={active}
               className={cn(
                  'flex h-7 shrink-0 items-center justify-center rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  label ? 'gap-1.5 px-2' : 'w-7',
                  active ? 'bg-muted text-foreground ring-1 ring-inset ring-ring/40' : 'text-muted-foreground hover:text-foreground',
               )}
            >
               {children}
               {label ? <span>{label}</span> : null}
            </button>
         </TooltipTrigger>
         <TooltipContent>{title}</TooltipContent>
      </Tooltip>
   );
}
