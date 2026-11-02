// -- React Imports --
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, Folder, LayoutDashboard, Search, User } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/** Where the element lives: the drawer (with its folder path), a character sheet, or a board. */
export type ElementWindowOwner =
   | { kind: 'drawer'; path?: readonly string[] }
   | { kind: 'sheet'; name: string }
   | { kind: 'board'; name: string };

interface OwnerSegment {
   icon?: LucideIcon;
   label: string;
}

function ownerSegments(owner: ElementWindowOwner, t: (key: string, options?: Record<string, unknown>) => string): OwnerSegment[] {
   switch (owner.kind) {
      case 'drawer':
         return [{ icon: Folder, label: t('ElementWindow.owner.drawer') }, ...(owner.path ?? []).map((label) => ({ label }))];
      case 'sheet':
         return [{ icon: User, label: t('ElementWindow.owner.sheet', { name: owner.name }) }];
      case 'board':
         return [{ icon: LayoutDashboard, label: t('ElementWindow.owner.board', { name: owner.name }) }];
   }
}

/**
 * The second header row: the owner trail, truncating first, and Find in drawer for drawer-backed windows
 * (shown when `onFindInDrawer` is given). It lives in the body, so it does not drag the window.
 */
export function ElementWindowOwnerRow({ owner, onFindInDrawer }: { owner: ElementWindowOwner; onFindInDrawer?: () => void }) {
   const { t } = useTranslation();
   const segments = ownerSegments(owner, t);

   return (
      <div className="flex h-[23px] shrink-0 items-center gap-2 border-b border-border px-2 text-[11.5px] text-muted-foreground">
         <span className="flex min-w-0 flex-1 items-center gap-[3px] overflow-hidden">
            {segments.map(({ icon: Icon, label }, index) => (
               <Fragment key={index}>
                  {index > 0 && <ChevronRight className="size-2.5 shrink-0 opacity-70" aria-hidden />}
                  <span className="inline-flex min-w-0 items-center gap-1">
                     {Icon && <Icon className="size-3 shrink-0" aria-hidden />}
                     <span className="truncate">{label}</span>
                  </span>
               </Fragment>
            ))}
         </span>
         {onFindInDrawer && (
            <button
               type="button"
               onClick={onFindInDrawer}
               className="-mr-0.5 inline-flex shrink-0 items-center gap-1 rounded-[4px] px-1.5 py-px text-[11.5px] font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
            >
               <Search className="size-[11px]" aria-hidden />
               {t('Common.findInDrawer')}
            </button>
         )}
      </div>
   );
}
