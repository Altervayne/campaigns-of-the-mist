// -- Utils Imports --
import { cn } from '@/lib/utils';

/** A labeled top-level tool in the map's main bar: an icon beside a short text label, pressed when active
    so the mode reads without hovering. Chrome is app tokens only. */
export function MapToolButton({ active, title, label, onClick, children }: { active: boolean; title: string; label: string; onClick: () => void; children: React.ReactNode }) {
   return (
      <button
         type="button"
         onClick={onClick}
         title={title}
         aria-label={title}
         aria-pressed={active}
         className={cn(
            'flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            active ? 'bg-muted text-foreground ring-1 ring-inset ring-ring/40' : 'text-muted-foreground hover:text-foreground',
         )}
      >
         {children}
         <span>{label}</span>
      </button>
   );
}
