// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { ON_LOOK } from '@/components/ui/buttonVariants';

/** A top-level tool in the map's main bar: pressed when active. With a `label` it reads icon + text (Select);
    without one it is a square icon button (the creation tools, whose glyphs are self-evident + whose click
    opens the detail sub-bar). `title` is the hover tooltip and the a11y label either way; an optional `shortcut`
    trails the tooltip as a muted keycap (kept out of the a11y label), and an optional `shortcutHint` adds a muted
    second line (e.g. a repeat-to-cycle note). Chrome is app tokens only. An optional `dataTutorial` stamps a
    `data-tutorial` anchor on the button for the tutorial engine. */
export function MapToolButton({ active, title, label, shortcut, shortcutHint, onClick, children, dataTutorial }: { active: boolean; title: string; label?: string; shortcut?: string; shortcutHint?: string; onClick: () => void; children: React.ReactNode; dataTutorial?: string }) {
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
                  'flex h-7 shrink-0 items-center justify-center rounded-sm text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  label ? 'gap-1.5 px-2' : 'w-7',
                  active ? ON_LOOK : 'text-muted-foreground hover:text-foreground',
               )}
            >
               {children}
               {label ? <span>{label}</span> : null}
            </button>
         </TooltipTrigger>
         <TooltipContent>
            <span>
               {title}
               {shortcut ? <span className="ml-1.5 text-primary-foreground/60">{shortcut}</span> : null}
            </span>
            {shortcutHint ? <span className="mt-0.5 block text-[11px] text-primary-foreground/60">{shortcutHint}</span> : null}
         </TooltipContent>
      </Tooltip>
   );
}
