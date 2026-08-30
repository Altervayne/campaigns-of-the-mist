// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';

// -- Icon Imports --
import { CornerUpRight, MoreHorizontal, Move, Pencil, Tag, Trash2 } from 'lucide-react';

// -- Component Imports --
import { AnchoredTagPickerMenu } from '@/components/molecules/tags/AnchoredTagPickerMenu';

// -- Local Imports --
import { DRAWER_MENU_TRIGGER_CLASS } from '@/components/molecules/drawer/drawerMenuTrigger';

/*
 * The search-result action menu: Jump-to-folder + rename / move / tags / delete. Every action is id-based,
 * so it works in every result state - even while the rich card is still a content-free skeleton. Shared by
 * the light List row and the rich Rich card (in the card's header-action slot). "Tags..." opens the shared
 * picker anchored to the trigger (search cards show read-only chips, so this is their apply path).
 */

interface DrawerResultMenuProps {
   onJumpTo: () => void;
   onRename: () => void;
   onDelete: () => void;
   onMove: () => void;
   /** The result's drawer item id; drives the "Tags..." apply popover. */
   drawerItemId: string;
   /** Extra classes for the trigger button (the row hides it until hover; the card keeps it visible). */
   triggerClassName?: string;
   /** Controlled open state, so a right-click on the result can drive the same menu (else uncontrolled). */
   open?: boolean;
   onOpenChange?: (open: boolean) => void;
}

export function DrawerResultMenu({ onJumpTo, onRename, onDelete, onMove, drawerItemId, triggerClassName, open, onOpenChange }: DrawerResultMenuProps) {
   const { t } = useTranslation();

   return (
      <AnchoredTagPickerMenu
         entityId={drawerItemId}
         open={open}
         onOpenChange={onOpenChange}
         trigger={
            <Button variant="ghost" size="icon" className={`h-6 w-6 shrink-0 cursor-pointer ${DRAWER_MENU_TRIGGER_CLASS} ${triggerClassName ?? ''}`}>
               <MoreHorizontal className="h-4 w-4" />
            </Button>
         }
      >
         {(openTags) => (
            <>
               <DropdownMenuItem onClick={onJumpTo} className="cursor-pointer">
                  <CornerUpRight className="mr-2 h-4 w-4" />
                  <span>{t('Drawer.search.jumpTo')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={onRename} className="cursor-pointer">
                  <Pencil className="mr-2 h-4 w-4" />
                  <span>{t('Drawer.Actions.rename')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={onMove} className="cursor-pointer">
                  <Move className="mr-2 h-4 w-4" />
                  <span>{t('Common.move')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={openTags} className="cursor-pointer">
                  <Tag className="mr-2 h-4 w-4" />
                  <span>{t('Drawer.Actions.tags')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={onDelete} className="cursor-pointer bg-destructive text-destructive-foreground">
                  <Trash2 className="mr-2 h-4 w-4 text-destructive-foreground" />
                  <span>{t('Drawer.Actions.delete')}</span>
               </DropdownMenuItem>
            </>
         )}
      </AnchoredTagPickerMenu>
   );
}
