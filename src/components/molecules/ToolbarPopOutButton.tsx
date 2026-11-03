// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Icon Imports --
import { PictureInPicture2 } from 'lucide-react';

// -- Hook Imports --
import { useElementPopOut } from '@/components/molecules/cards/ElementPopOutContext';

// -- Type Imports --
import type { MouseEvent } from 'react';

/**
 * The hover handle's Pop out button: opens the element in a window beside it. Renders nothing without a Pop
 * out provider, or while a window could not open.
 */
export function ToolbarPopOutButton({ className, tooltipSide }: { className: string; tooltipSide: 'top' | 'right' | 'bottom' | 'left' }) {
   const { t } = useTranslation();
   const popOut = useElementPopOut();
   if (!popOut) return null;

   const label = t('ElementWindow.popOut');
   const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
      // The handle root carries `data-toolbar-handle`; its parent is the element the handle belongs to.
      const element = event.currentTarget.closest('[data-toolbar-handle]')?.parentElement;
      popOut(element ? element.getBoundingClientRect() : null);
   };

   return (
      <Tooltip>
         <TooltipTrigger asChild>
            <Button variant="outline" size="icon" aria-label={label} className={className} onClick={handleClick}>
               <PictureInPicture2 className="h-4 w-4 coarse:h-5 coarse:w-5" />
            </Button>
         </TooltipTrigger>
         <TooltipContent side={tooltipSide}>{label}</TooltipContent>
      </Tooltip>
   );
}
