// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { DndContext, DragOverlay, closestCenter } from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent, SensorDescriptor, SensorOptions } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';

// -- Component Imports --
import MobileFolderItem from '@/components/mobile/drawer/MobileFolderItem';
import MobileDrawerItem from '@/components/mobile/drawer/MobileDrawerItem';
import MobileDrawerDragOverlay from '@/components/mobile/drawer/MobileDrawerDragOverlay';
import { MistEmptyState } from '@/components/mist/MistEmptyState';
import { Scroller } from '@/components/ui/Scroller';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { restrictToVerticalAxis } from '@/lib/utils/dndModifiers';

// -- Type Imports --
import type { DrawerFolderRecord, DrawerItemRecord } from '@/lib/drawer/drawerRecords';



interface MobileDrawerBrowseListProps {
   sensors: SensorDescriptor<SensorOptions>[];
   onDragStart: (event: DragStartEvent) => void;
   onDragEnd: (event: DragEndEvent) => void;
   onDragCancel: () => void;
   /** False when the open folder holds neither subfolders nor items; drives the empty state. */
   hasContent: boolean;
   /** The open folder's id (null at root); selects which empty-state copy applies. */
   currentFolderId: string | null;
   folders: readonly DrawerFolderRecord[];
   items: readonly DrawerItemRecord[];
   /** Sortable id lists, memoized by the caller so each `SortableContext` keeps a stable set. */
   folderIds: string[];
   itemIds: string[];
   childCounts: ReadonlyMap<string, { folderCount: number; itemCount: number }>;
   onNavigate: (folderId: string | null) => void;
   onFolderLongPress: (folderId: string, folderName: string, position: { x: number; y: number }) => void;
   onItemLongPress: (itemId: string, itemName: string, position: { x: number; y: number }) => void;
   isCompactView: boolean;
   isLeftHanded: boolean;
   /** The folder being dragged, if the active drag is a folder. */
   activeFolder: DrawerFolderRecord | undefined;
   /** The item being dragged, if the active drag is an item. */
   activeItem: DrawerItemRecord | undefined;
}

/**
 * The browse half of the drawer body: the open folder's subfolders and items as
 * two reorderable lists, plus the overlay snapshot that follows the pointer.
 *
 * Renders the `DndContext` as its own root. This is one arm of the drawer's
 * browse/search ternary, so the context unmounts whenever a search starts; the
 * drag state driving it lives in the caller and survives that swap.
 */
export default function MobileDrawerBrowseList({
   sensors,
   onDragStart,
   onDragEnd,
   onDragCancel,
   hasContent,
   currentFolderId,
   folders,
   items,
   folderIds,
   itemIds,
   childCounts,
   onNavigate,
   onFolderLongPress,
   onItemLongPress,
   isCompactView,
   isLeftHanded,
   activeFolder,
   activeItem,
}: MobileDrawerBrowseListProps) {
   const { t } = useTranslation();

   return (
      <DndContext
         sensors={sensors}
         collisionDetection={closestCenter}
         modifiers={[restrictToVerticalAxis]}
         onDragStart={onDragStart}
         onDragEnd={onDragEnd}
         onDragCancel={onDragCancel}
      >
         <Scroller className="flex-1 min-h-0" viewportClassName={cn('p-3 space-y-2', !hasContent && 'flex flex-col')}>
            {!hasContent && (
               <MistEmptyState className="flex-1" groundClassName="-mx-3 -mb-3">
                  <p className="px-8 text-muted-foreground">
                     {currentFolderId
                        ? t('Drawer.emptyFolder')
                        : t('Drawer.emptyDrawer')}
                  </p>
               </MistEmptyState>
            )}

            {/* Folders */}
            <SortableContext items={folderIds} strategy={verticalListSortingStrategy}>
               {folders.map((folder) => (
                  <MobileFolderItem
                     key={folder.id}
                     folder={folder}
                     folderCount={childCounts.get(folder.id)?.folderCount ?? 0}
                     itemCount={childCounts.get(folder.id)?.itemCount ?? 0}
                     onNavigate={onNavigate}
                     onLongPress={onFolderLongPress}
                     isLeftHanded={isLeftHanded}
                  />
               ))}
            </SortableContext>

            {/* Separator if both folders and items exist */}
            {folders.length > 0 && items.length > 0 && (
               <div className="border-t border-border my-2" />
            )}

            {/* Items */}
            <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
               {items.map((item) => (
                  <MobileDrawerItem
                     key={item.id}
                     item={item}
                     isCompact={isCompactView}
                     onLongPress={onItemLongPress}
                     isLeftHanded={isLeftHanded}
                  />
               ))}
            </SortableContext>
         </Scroller>

         {/* Overlay snapshot of the active row, floating with the pointer */}
         <DragOverlay dropAnimation={null}>
            <MobileDrawerDragOverlay
               activeFolder={activeFolder}
               activeItem={activeItem}
               folderCount={activeFolder ? childCounts.get(activeFolder.id)?.folderCount ?? 0 : 0}
               itemCount={activeFolder ? childCounts.get(activeFolder.id)?.itemCount ?? 0 : 0}
               isCompact={isCompactView}
               isLeftHanded={isLeftHanded}
            />
         </DragOverlay>
      </DndContext>
   );
}
