// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { ON_LOOK } from '@/components/ui/buttonVariants';

/** A sticky, pressed-state toggle in the mode segment (Elements / Drawing). Carries a text label beside its
    stable icon so the modes read distinct from the icon-only clusters below. `title` is the bespoke hover
    tooltip and the a11y label. Chrome is app tokens only. */
export function ToolToggleButton({ title, label, active, onClick, children }: { title: string; label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
   return (
      <Tooltip>
         <TooltipTrigger asChild>
            <button
               type="button"
               onClick={onClick}
               aria-label={title}
               aria-pressed={active}
               className={cn(
                  'flex h-6 shrink-0 items-center justify-center gap-1.5 rounded px-2.5 text-sm hover:bg-muted cursor-pointer',
                  active ? ON_LOOK : 'text-foreground',
               )}
            >
               {children}
               <span>{label}</span>
            </button>
         </TooltipTrigger>
         <TooltipContent>{title}</TooltipContent>
      </Tooltip>
   );
}
