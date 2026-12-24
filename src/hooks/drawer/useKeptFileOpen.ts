// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Local Imports --
import { openKeptFile } from '@/lib/keptFiles/keptFileActions';

// -- Type Imports --
import type { KeyboardEvent, MouseEvent, SyntheticEvent } from 'react';
import type { DraggableSyntheticListeners } from '@dnd-kit/core';
import type { DrawerItem } from '@/lib/types/drawer';

/** Whether the event is on the row itself, not on a button of it or in a popover it opened. */
function isOnRow({ target, currentTarget }: SyntheticEvent): boolean {
   const element = target as Element;
   if (!currentTarget.contains(element)) return false;
   const control = element.closest('button, a, input');
   return !control || !currentTarget.contains(control);
}

/**
 * Makes a kept file's row open on click and Enter; spread the result after the drag listeners. Enter would start
 * a keyboard drag on any other row, and Space still does. Other items get nothing.
 */
export function useKeptFileOpen({ id, type }: Pick<DrawerItem, 'id' | 'type'>) {
   const { t } = useTranslation();

   return (dragListeners: DraggableSyntheticListeners, isBeingDragged: boolean) => {
      if (type !== 'KEPT_FILE') return undefined;
      return {
         onClick: (event: MouseEvent) => {
            if (isOnRow(event)) void openKeptFile(id, t);
         },
         onKeyDown: (event: KeyboardEvent) => {
            if (event.key !== 'Enter' || isBeingDragged) dragListeners?.onKeyDown?.(event);
            else if (isOnRow(event)) void openKeptFile(id, t);
         },
      };
   };
}
