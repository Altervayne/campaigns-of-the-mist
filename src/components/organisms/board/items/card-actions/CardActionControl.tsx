// -- React Imports --
import type { ReactNode } from 'react';

// -- Component Imports --
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { ON_LOOK } from '@/components/ui/buttonVariants';

/** Where a card action renders: an icon button in the board toolbar, or a labelled item in a dropdown menu. */
export type CardActionVariant = 'toolbar' | 'menu';

interface CardActionControlProps {
   variant: CardActionVariant;
   icon: ReactNode;
   label: string;
   /** Pressed look in the toolbar (an expanded card's collapse toggle). */
   active?: boolean;
   disabled?: boolean;
   onActivate: () => void;
}

/**
 * One card action in either host. The toolbar button stops the pointer so a click on a board item's toolbar
 * never starts a move; the menu item runs on select and closes its menu.
 */
export function CardActionControl({ variant, icon, label, active = false, disabled = false, onActivate }: CardActionControlProps) {
   if (variant === 'menu') {
      return (
         <DropdownMenuItem disabled={disabled} onSelect={onActivate}>
            {icon}
            {label}
         </DropdownMenuItem>
      );
   }
   return (
      <button
         type="button"
         title={label}
         aria-label={label}
         disabled={disabled}
         onPointerDown={(event) => event.stopPropagation()}
         onClick={onActivate}
         className={cn(
            'flex cursor-pointer items-center justify-center rounded p-1',
            active ? ON_LOOK : 'text-popover-foreground hover:bg-muted',
         )}
      >
         {icon}
      </button>
   );
}
