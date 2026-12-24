// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { TriangleAlert } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { plainText } from '@/lib/utils/plainText';

// -- Type Imports --
import type { CSSProperties, ReactNode } from 'react';

interface DamagedItemPanelProps {
   /** The item's stored name; anything but a plain string is left out. */
   name: unknown;
   /** One tight row, for a tracker-sized box. */
   isCompact?: boolean;
   /** A control at the end of the row. */
   action?: ReactNode;
   className?: string;
   style?: CSSProperties;
}

/**
 * The box shown for an item that cannot be drawn: its name and a short note, on the app tokens. A tall panel
 * keeps its text at the top, where a cropped preview still shows it.
 */
export function DamagedItemPanel({ name, isCompact = false, action, className, style }: DamagedItemPanelProps) {
   const { t } = useTranslation();
   const label = plainText(name).trim();

   return (
      <div
         style={style}
         className={cn(
            'flex items-center overflow-hidden rounded-md border-2 border-border bg-card text-card-foreground',
            isCompact ? 'gap-2 px-2 py-1' : 'flex-col gap-2 p-4 text-center',
            className,
         )}
      >
         <TriangleAlert aria-hidden className={cn('shrink-0 text-muted-foreground', isCompact ? 'h-5 w-5' : 'h-8 w-8')} />
         <div className={cn('min-w-0', isCompact ? 'flex-1' : 'w-full')}>
            {label && <p title={label} className="truncate text-sm font-semibold">{label}</p>}
            <p className="text-xs leading-tight text-muted-foreground">{t('Common.cannotDisplay')}</p>
         </div>
         {action}
      </div>
   );
}
