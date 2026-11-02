// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Bookmark, Copy, RefreshCw, Trash2, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

export type ElementWindowChipKind = 'live' | 'saved' | 'copy' | 'sourceRemoved' | 'updated';

const CHIPS: Record<ElementWindowChipKind, { icon: LucideIcon; labelKey: string; className: string }> = {
   live: { icon: Zap, labelKey: 'ElementWindow.chip.live', className: 'border-primary bg-primary text-primary-foreground' },
   saved: { icon: Bookmark, labelKey: 'ElementWindow.chip.saved', className: 'border-muted-foreground bg-muted' },
   copy: { icon: Copy, labelKey: 'ElementWindow.chip.copy', className: 'border-dashed border-muted-foreground bg-transparent' },
   sourceRemoved: { icon: Trash2, labelKey: 'ElementWindow.chip.sourceRemoved', className: 'border-destructive bg-destructive text-destructive-foreground' },
   updated: { icon: RefreshCw, labelKey: 'ElementWindow.chip.updated', className: 'border-ring bg-transparent' },
};

/**
 * A record-state chip: always an icon plus a text label, so the state never rides on color alone. The Updated
 * chip drops its visible label below the window's container width (the text stays for screen readers); the
 * window root is the size container.
 */
export function ElementWindowRecordChip({ kind }: { kind: ElementWindowChipKind }) {
   const { t } = useTranslation();
   const { icon: Icon, labelKey, className } = CHIPS[kind];
   const label = t(labelKey);
   const collapsible = kind === 'updated';

   return (
      <span
         title={collapsible ? label : undefined}
         className={cn(
            'inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-[7px] text-[11px] font-semibold',
            'border-border bg-muted/60 text-foreground',
            collapsible && 'px-[5px] @min-[320px]:px-[7px]',
            className,
         )}
      >
         <Icon className="size-3" aria-hidden />
         <span className={cn(collapsible && 'sr-only @min-[320px]:not-sr-only')}>{label}</span>
      </span>
   );
}
