// -- React Imports --
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';

// -- Icon Imports --
import { MoreHorizontal } from 'lucide-react';

// -- Utils Imports --
import { drawerItemMenuActions } from '@/lib/drawer/drawerMenuActions';
import { openKeptFile } from '@/lib/keptFiles/keptFileActions';
import { openDrawerItemWindow } from '@/lib/drawer/openDrawerItemWindow';

// -- Hook Imports --
import { useCanOpenInWindow } from '@/hooks/elementWindow/useCanOpenInWindow';

// -- Component Imports --
import { AnchoredTagPickerMenu } from '@/components/molecules/tags/AnchoredTagPickerMenu';
import { DrawerActionMenuItems } from '@/components/molecules/drawer/DrawerActionMenuItems';

// -- Local Imports --
import { DRAWER_MENU_TRIGGER_CLASS } from '@/components/molecules/drawer/drawerMenuTrigger';

// -- Type Imports --
import type { DrawerItemSummary } from '@/lib/drawer/drawerRepository';

/*
 * The search-result action menu: the shared drawer actions plus Jump-to-folder. Every action is id-based,
 * so it works in every result state - even while the rich card is still a content-free skeleton, which is
 * why Export (it needs the content) is not offered here. Shared by the light List row and the rich Rich card
 * (in the card's header-action slot). "Tags..." opens the shared picker anchored to the trigger (search
 * cards show read-only chips, so this is their apply path). "Open in window" anchors to the result's row,
 * found from the trigger through the `data-drawer-row` marker.
 */

interface DrawerResultMenuProps {
   onJumpTo: () => void;
   onRename: () => void;
   onDelete: () => void;
   onMove: () => void;
   /** The result's summary; drives the action list, the "Tags..." popover and the window label. */
   summary: Pick<DrawerItemSummary, 'id' | 'name' | 'type'>;
   /** Extra classes for the trigger button (the row hides it until hover; the card keeps it visible). */
   triggerClassName?: string;
   /** Controlled open state, so a right-click on the result can drive the same menu (else uncontrolled). */
   open?: boolean;
   onOpenChange?: (open: boolean) => void;
}

export function DrawerResultMenu({ onJumpTo, onRename, onDelete, onMove, summary, triggerClassName, open, onOpenChange }: DrawerResultMenuProps) {
   const { t } = useTranslation();
   const triggerRef = useRef<HTMLButtonElement>(null);
   const canOpenInWindow = useCanOpenInWindow(summary.type);
   const handleOpenInWindow = () => openDrawerItemWindow(summary.id, summary.name, triggerRef.current?.closest('[data-drawer-row]') ?? null);

   return (
      <AnchoredTagPickerMenu
         entityId={summary.id}
         open={open}
         onOpenChange={onOpenChange}
         trigger={
            <Button ref={triggerRef} variant="ghost" size="icon" className={`h-6 w-6 shrink-0 cursor-pointer ${DRAWER_MENU_TRIGGER_CLASS} ${triggerClassName ?? ''}`}>
               <MoreHorizontal className="h-4 w-4" />
            </Button>
         }
      >
         {(openTags) => (
            <DrawerActionMenuItems
               actions={drawerItemMenuActions(summary, { canOpenInWindow, withJumpTo: true, withExport: false })}
               handlers={{
                  OPEN: () => void openKeptFile(summary.id, t),
                  OPEN_IN_WINDOW: handleOpenInWindow,
                  JUMP_TO: onJumpTo,
                  RENAME: onRename,
                  MOVE: onMove,
                  TAGS: openTags,
                  DELETE: onDelete,
               }}
            />
         )}
      </AnchoredTagPickerMenu>
   );
}
