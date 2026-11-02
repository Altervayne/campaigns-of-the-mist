// -- React Imports --
import { forwardRef } from 'react';
import type { ComponentPropsWithoutRef } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Ellipsis } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { HEADER_ICON_BUTTON_CLASS } from './elementWindowStyles';

/**
 * The overflow trigger in the title row. Forwards its ref and props so a menu primitive can adopt it as its
 * trigger (`asChild`); it holds the menu-open look through the trigger's `data-state`.
 */
export const ElementWindowMoreActions = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<'button'>>(
   function ElementWindowMoreActions({ className, ...rest }, ref) {
      const { t } = useTranslation();
      const label = t('ElementWindow.moreActions');

      return (
         <button
            ref={ref}
            type="button"
            aria-label={label}
            title={label}
            {...rest}
            className={cn(HEADER_ICON_BUTTON_CLASS, 'data-[state=open]:bg-muted data-[state=open]:text-foreground', className)}
         >
            <Ellipsis className="size-[15px]" />
         </button>
      );
   },
);
