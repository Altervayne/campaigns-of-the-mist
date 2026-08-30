// -- React Imports --
import type { ReactNode } from 'react';

// -- Basic UI Imports --
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// -- Component Imports --
import { TagPicker } from './TagPicker';

// -- Type Imports --
import type { TaggableEntityType } from '@/lib/tags/tagRecords';

/*
 * The desktop apply surface: {@link TagPicker} floating in a popover off an arbitrary trigger (the card's
 * "+" chip today). The content is portaled, so it never rides the trigger's drag/select handlers; pointer
 * events are stopped inside it as a second guard on a draggable host.
 */
export function TagPickerPopover({
   entityType,
   entityId,
   children,
   align = 'start',
}: {
   entityType: TaggableEntityType;
   entityId: string;
   /** The popover trigger (rendered `asChild`). */
   children: ReactNode;
   align?: 'start' | 'center' | 'end';
}) {
   return (
      <Popover>
         <PopoverTrigger asChild>{children}</PopoverTrigger>
         <PopoverContent align={align} className="w-72 p-0" onPointerDown={(event) => event.stopPropagation()}>
            <TagPicker entityType={entityType} entityId={entityId} />
         </PopoverContent>
      </Popover>
   );
}
