// -- React Imports --
import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';

// -- Icon Imports --
import { AppWindow, CornerUpRight, Highlighter, Move, Pencil, Tag, Trash2, Upload } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

// -- Type Imports --
import type { DrawerMenuAction } from '@/lib/drawer/drawerMenuActions';

/*
 * Renders a drawer actions list (see `drawerMenuActions`) as dropdown items. Every drawer surface mounts
 * this inside its own menu container, so the labels, icons and the destructive Delete style live here once.
 */

const ACTION_VIEW: Record<DrawerMenuAction, { icon: LucideIcon; labelKey: string }> = {
   OPEN_IN_WINDOW: { icon: AppWindow, labelKey: 'Common.openInWindow' },
   JUMP_TO: { icon: CornerUpRight, labelKey: 'Drawer.search.jumpTo' },
   RENAME: { icon: Pencil, labelKey: 'Drawer.Actions.rename' },
   MOVE: { icon: Move, labelKey: 'Common.move' },
   TAGS: { icon: Tag, labelKey: 'Drawer.Actions.tags' },
   EXPORT: { icon: Upload, labelKey: 'Drawer.Actions.export' },
   EXPORT_ANNOTATIONS: { icon: Highlighter, labelKey: 'Drawer.Actions.exportAnnotations' },
   DELETE: { icon: Trash2, labelKey: 'Drawer.Actions.delete' },
};

export function DrawerActionMenuItems({ actions, handlers }: {
   actions: readonly DrawerMenuAction[];
   handlers: Partial<Record<DrawerMenuAction, (event: MouseEvent) => void>>;
}) {
   const { t } = useTranslation();

   return (
      <>
         {actions.map((action) => {
            const { icon: Icon, labelKey } = ACTION_VIEW[action];
            const destructive = action === 'DELETE';
            return (
               <DropdownMenuItem
                  key={action}
                  onClick={handlers[action]}
                  className={destructive ? 'cursor-pointer bg-destructive text-destructive-foreground' : 'cursor-pointer'}
               >
                  <Icon className={destructive ? 'mr-2 h-4 w-4 text-destructive-foreground' : 'mr-2 h-4 w-4'} />
                  <span>{t(labelKey)}</span>
               </DropdownMenuItem>
            );
         })}
      </>
   );
}
