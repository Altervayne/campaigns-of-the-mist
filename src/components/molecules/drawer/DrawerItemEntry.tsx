// -- React Imports --
import React from 'react';
import { useTranslation } from 'react-i18next';

// -- DnD Component Imports --
import { Sortable, DragStaticWrapper } from '@/components/dnd';

// -- Basic UI Imports --
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';

// -- Icon Imports --
import { MoreHorizontal, Pencil, Trash2, Move, Upload, Highlighter } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { canExportPdfMarkup, exportDrawerItem, exportDrawerItemMarkup } from '@/lib/drawer/exportDrawerItem';
import { DRAG_TYPES } from '@/lib/constants/dragDrop';

// -- Hook Imports --
import { useDrawerRowReveal } from '@/hooks/drawer/useDrawerRowReveal';

// -- Component Imports --
import { DrawerItemPreview } from '@/components/organisms/drawer/DrawerItemPreview';
import { DRAWER_MENU_TRIGGER_CLASS } from '@/components/molecules/drawer/drawerMenuTrigger';

// -- Type Imports --
import type { DrawerItem } from '@/lib/types/drawer';



export function DrawerItemEntry({ item, parentFolderId, onRename, onDelete, onMove }: { item: DrawerItem & { createdAt?: number; updatedAt?: number }, parentFolderId: string | null, onRename: () => void, onDelete: () => void, onMove: () => void }) {
   const { t } = useTranslation();
   const { ref: revealRef, isRevealed } = useDrawerRowReveal(item.id);
   // Right-click opens the actions menu (anchored to its trigger), so the context gesture drives the same
   // menu the "..." button does.
   const [menuOpen, setMenuOpen] = React.useState(false);

   const handleExport = async (e: React.MouseEvent) => {
      e.stopPropagation();
      await exportDrawerItem(item, t);
   };

   const handleExportMarkup = (e: React.MouseEvent) => {
      e.stopPropagation();
      exportDrawerItemMarkup(item, t);
   };

   return (
      <Sortable
         id={item.id}
         data={{
            type: DRAG_TYPES.DRAWER_ITEM,
            item: item,
            parentFolderId,
            isDrawer: true
         }}
      >
         {({ dragAttributes, dragListeners, isBeingDragged }) => (
            <DragStaticWrapper isBeingDragged={isBeingDragged}>
               <div
                  ref={revealRef}
                  data-drawer-item-id={item.id}
                  className={cn('relative group/item rounded-lg data-[state=open]:bg-muted', isRevealed && 'motion-safe:animate-drawer-reveal')}
                  onContextMenu={(e) => { e.preventDefault(); setMenuOpen(true); }}
               >
                  <div {...dragAttributes} {...dragListeners} className="cursor-grab">
                     <DrawerItemPreview item={item} lazy tags="apply" />
                  </div>
                  <div className="absolute top-1 right-1 z-10">
                     <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                        <DropdownMenuTrigger asChild>
                           <Button variant="ghost" size="icon" className={`h-6 w-6 opacity-0 group-hover/item:opacity-100 transition-opacity cursor-pointer ${DRAWER_MENU_TRIGGER_CLASS}`}>
                              <MoreHorizontal className="h-4 w-4" />
                           </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent onClick={(e) => e.stopPropagation()}>
                           <DropdownMenuItem onClick={onRename} className="cursor-pointer">
                              <Pencil className="mr-2 h-4 w-4" />
                              <span>{t('Drawer.Actions.rename')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem onClick={onMove} className="cursor-pointer">
                              <Move className="mr-2 h-4 w-4" />
                              <span>{t('Common.move')}</span>
                           </DropdownMenuItem>
                           <DropdownMenuItem onClick={handleExport} className="cursor-pointer">
                              <Upload className="mr-2 h-4 w-4" />
                              <span>{t('Drawer.Actions.export')}</span>
                           </DropdownMenuItem>
                           {canExportPdfMarkup(item) && (
                              <DropdownMenuItem onClick={handleExportMarkup} className="cursor-pointer">
                                 <Highlighter className="mr-2 h-4 w-4" />
                                 <span>{t('Drawer.Actions.exportAnnotations')}</span>
                              </DropdownMenuItem>
                           )}
                           <DropdownMenuItem onClick={onDelete} className="bg-destructive text-destructive-foreground cursor-pointer">
                              <Trash2 className="text-destructive-foreground mr-2 h-4 w-4" />
                              <span>{t('Drawer.Actions.delete')}</span>
                           </DropdownMenuItem>
                        </DropdownMenuContent>
                     </DropdownMenu>
                  </div>
               </div>
            </DragStaticWrapper>
         )}
      </Sortable>
   );
};
