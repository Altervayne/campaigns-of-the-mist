// -- React Imports --
import { useState, type ReactNode } from 'react';

// -- Basic UI Imports --
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';

// -- Component Imports --
import { TagPicker } from './TagPicker';

// -- Type Imports --
import type { TaggableEntityType } from '@/lib/tags/tagRecords';

/*
 * A "..." actions dropdown whose items can open the shared TagPicker in a popover anchored to the same
 * trigger. The picker floats off the trigger (not a nested menu), so its list and inline-create never ride
 * the host row/card's drag or select handlers. `children` gets `openTags` - wire it to a "Tags..." item.
 */
export function AnchoredTagPickerMenu({
   entityId,
   entityType = 'drawerItem',
   trigger,
   open,
   onOpenChange,
   children,
}: {
   entityId: string;
   entityType?: TaggableEntityType;
   /** The "..." trigger button (rendered `asChild`). */
   trigger: ReactNode;
   /** Controlled dropdown open state, so a right-click on the host can drive the same menu. */
   open?: boolean;
   onOpenChange?: (open: boolean) => void;
   /** The menu items; call the supplied opener from a "Tags..." entry. */
   children: (openTags: () => void) => ReactNode;
}) {
   // Opening waits a tick so the selecting click's own pointer events don't read as an outside-click that
   // immediately dismisses the freshly-opened popover.
   const [tagsOpen, setTagsOpen] = useState(false);
   const openTags = (): void => {
      setTimeout(() => setTagsOpen(true), 0);
   };

   return (
      <Popover open={tagsOpen} onOpenChange={setTagsOpen}>
         <DropdownMenu open={open} onOpenChange={onOpenChange}>
            <DropdownMenuTrigger asChild onClick={(event) => event.stopPropagation()}>
               <PopoverAnchor asChild>{trigger}</PopoverAnchor>
            </DropdownMenuTrigger>
            <DropdownMenuContent onClick={(event) => event.stopPropagation()}>{children(openTags)}</DropdownMenuContent>
         </DropdownMenu>
         <PopoverContent align="end" className="w-72 p-0" onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
            <TagPicker entityType={entityType} entityId={entityId} />
         </PopoverContent>
      </Popover>
   );
}
