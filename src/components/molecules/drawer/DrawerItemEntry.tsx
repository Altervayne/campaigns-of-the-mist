// -- React Imports --
import React from 'react';
import { useTranslation } from 'react-i18next';

// -- DnD Component Imports --
import { Sortable, DragStaticWrapper } from '@/components/dnd';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';

// -- Icon Imports --
import { MoreHorizontal } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { exportDrawerItem, exportDrawerItemMarkup } from '@/lib/drawer/exportDrawerItem';
import { openFromDrawer } from '@/lib/drawer/openUnavailableItem';
import { drawerItemMenuActions } from '@/lib/drawer/drawerMenuActions';
import { openDrawerItemWindow } from '@/lib/drawer/openDrawerItemWindow';
import { DRAG_TYPES } from '@/lib/constants/dragDrop';

// -- Hook Imports --
import { useDrawerRowReveal } from '@/hooks/drawer/useDrawerRowReveal';
import { useUnavailableOpen } from '@/hooks/drawer/useUnavailableOpen';
import { useCanOpenInWindow } from '@/hooks/elementWindow/useCanOpenInWindow';

// -- Component Imports --
import { DrawerItemPreview } from '@/components/organisms/drawer/DrawerItemPreview';
import { DRAWER_MENU_TRIGGER_CLASS } from '@/components/molecules/drawer/drawerMenuTrigger';
import { DrawerActionMenuItems } from '@/components/molecules/drawer/DrawerActionMenuItems';
import { AnchoredTagPickerMenu } from '@/components/molecules/tags/AnchoredTagPickerMenu';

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

   const openProps = useUnavailableOpen(item);
   const canOpenInWindow = useCanOpenInWindow(item.type);
   const handleOpenInWindow = () => openDrawerItemWindow(item.id, item.name, revealRef.current);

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
                  className={cn('relative group/item rounded-md data-[state=open]:bg-muted', isRevealed && 'motion-safe:animate-drawer-reveal')}
                  onContextMenu={(e) => { e.preventDefault(); setMenuOpen(true); }}
               >
                  <div {...dragAttributes} {...dragListeners} {...openProps(dragListeners, isBeingDragged)} className="cursor-grab">
                     <DrawerItemPreview item={item} lazy tags="apply" />
                  </div>
                  <div className="absolute top-1 right-1 z-10">
                     <AnchoredTagPickerMenu
                        entityId={item.id}
                        open={menuOpen}
                        onOpenChange={setMenuOpen}
                        trigger={
                           <Button variant="ghost" size="icon" className={`h-6 w-6 opacity-0 group-hover/item:opacity-100 transition-opacity cursor-pointer ${DRAWER_MENU_TRIGGER_CLASS}`}>
                              <MoreHorizontal className="h-4 w-4" />
                           </Button>
                        }
                     >
                        {(openTags) => (
                           <DrawerActionMenuItems
                              actions={drawerItemMenuActions(item, { canOpenInWindow })}
                              handlers={{
                                 OPEN: () => openFromDrawer(item, t),
                                 OPEN_IN_WINDOW: handleOpenInWindow,
                                 RENAME: onRename,
                                 MOVE: onMove,
                                 TAGS: openTags,
                                 EXPORT: handleExport,
                                 EXPORT_ANNOTATIONS: handleExportMarkup,
                                 DELETE: onDelete,
                              }}
                           />
                        )}
                     </AnchoredTagPickerMenu>
                  </div>
               </div>
            </DragStaticWrapper>
         )}
      </Sortable>
   );
};
