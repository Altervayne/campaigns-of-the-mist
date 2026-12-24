// -- React Imports --
import type { ReactNode } from 'react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Local Imports --
import { MistGround } from './MistGround';

/*
 * A "nothing here yet" area: the message centred on clean background, the mist ground along the bottom edge.
 * The ground takes only the room left under the message and is clipped to it, so it adds no height and never
 * reaches the text. The area needs a height of its own, from `className`.
 */

interface MistEmptyStateProps {
   children: ReactNode;
   className?: string;
   /** Bleeds the ground over the padding around the area. */
   groundClassName?: string;
}

export function MistEmptyState({ children, className, groundClassName }: MistEmptyStateProps) {
   return (
      <div className={cn('flex flex-col', className)}>
         <div className="flex-1" />
         <div className="flex shrink-0 flex-col items-center py-8 text-center">{children}</div>
         <div className={cn('relative min-h-0 flex-1 overflow-hidden', groundClassName)}>
            <MistGround className="absolute inset-x-0 bottom-0" />
         </div>
      </div>
   );
}
