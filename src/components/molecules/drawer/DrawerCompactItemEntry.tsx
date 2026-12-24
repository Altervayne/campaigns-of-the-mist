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
import { DrawerListRow, DrawerListRowFrame } from '@/components/molecules/drawer/DrawerListRow';
import { DrawerActionMenuItems } from '@/components/molecules/drawer/DrawerActionMenuItems';
import { AnchoredTagPickerMenu } from '@/components/molecules/tags/AnchoredTagPickerMenu';
import { DrawerListTagRow } from '@/components/molecules/tags/DrawerListTagRow';
import { DRAWER_MENU_TRIGGER_CLASS } from '@/components/molecules/drawer/drawerMenuTrigger';
import { drawerItemCardTypeClass } from '@/lib/theme/drawerItemCardTypeClass';

// -- Type Imports --
import type { DrawerItem } from '@/lib/types/drawer';

export function DrawerCompactItemEntry({ item, parentFolderId, onRename, onDelete, onMove, isPreview = false }: { item: DrawerItem & { createdAt?: number; updatedAt?: number }, parentFolderId?: string | null, onRename?: () => void, onDelete?: () => void, onMove?: () => void, isPreview?: boolean }) {
   const { t } = useTranslation();
   const { ref: revealRef, isRevealed } = useDrawerRowReveal(item.id);
   // Right-click opens the row's actions menu, matching the rich card.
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
         data={{ type: DRAG_TYPES.DRAWER_ITEM, item, parentFolderId: parentFolderId ?? null, isDrawer: true }}
         disabled={isPreview}
      >
         {({ dragAttributes, dragListeners, isBeingDragged }) => (
            <DragStaticWrapper isBeingDragged={isBeingDragged}>
               <DrawerListRowFrame
                  containerRef={revealRef}
                  className={cn(isPreview && 'border-2 border-border bg-muted/50', isRevealed && 'motion-safe:animate-drawer-reveal')}
                  onContextMenu={!isPreview ? (e) => { e.preventDefault(); setMenuOpen(true); } : undefined}
                  menu={!isPreview &&
                     <AnchoredTagPickerMenu
                        entityId={item.id}
                        open={menuOpen}
                        onOpenChange={setMenuOpen}
                        trigger={
                           <Button variant="ghost" size="icon" className={`h-6 w-6 shrink-0 opacity-0 transition-opacity group-hover/row:opacity-100 ${DRAWER_MENU_TRIGGER_CLASS}`}>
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
                  }
               >
                  {/* The whole row is the drag handle; the menu overlays it on hover (a sibling, so a menu
                      click never starts a drag). */}
                  <div {...dragAttributes} {...dragListeners} {...openProps(dragListeners, isBeingDragged)} data-drawer-item-id={item.id} className="cursor-grab">
                     <DrawerListRow
                        itemId={item.id}
                        type={item.type}
                        name={item.name}
                        game={item.game}
                        createdAt={item.createdAt}
                        updatedAt={item.updatedAt}
                        cardTypeClass={drawerItemCardTypeClass(item.type, item.game, item.content)}
                        tagRow={!isPreview && <DrawerListTagRow entityType="drawerItem" entityId={item.id} />}
                     />
                  </div>
               </DrawerListRowFrame>
            </DragStaticWrapper>
         )}
      </Sortable>
   );
}
