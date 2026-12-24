// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { ON_LOOK } from '@/components/ui/buttonVariants';

/** A button in the canvas palette/view toolbar. `active` gives it a pressed-toggle state (aria-pressed + tint).
    `title` is the bespoke hover tooltip and the a11y label. */
export function ToolbarButton({ title, onClick, active, dataTutorial, children }: { title: string; onClick: () => void; active?: boolean; dataTutorial?: string; children: React.ReactNode }) {
   return (
      <Tooltip>
         <TooltipTrigger asChild>
            <button
               type="button"
               onClick={onClick}
               aria-label={title}
               aria-pressed={active}
               data-tutorial={dataTutorial}
               className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded text-foreground hover:bg-muted cursor-pointer',
                  active && ON_LOOK,
               )}
            >
               {children}
            </button>
         </TooltipTrigger>
         <TooltipContent>{title}</TooltipContent>
      </Tooltip>
   );
}
