// -- React Imports --
import type { ReactNode } from 'react';

/** The pinned action strip under the body. Direct children (buttons) share the width equally at footer height. */
export function ElementWindowFooter({ children }: { children: ReactNode }) {
   return (
      <div className="flex shrink-0 gap-2 border-t border-border bg-popover p-2 [&>*]:h-7! [&>*]:flex-1 [&>*]:px-2.5! [&>*]:text-[12.5px]!">
         {children}
      </div>
   );
}
