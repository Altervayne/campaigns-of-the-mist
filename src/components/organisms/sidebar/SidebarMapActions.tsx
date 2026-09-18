// -- React Imports --
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Icon Imports --
import { Save, SaveAll, Upload, Download, RefreshCw, Eye, Pencil } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Component Imports --
import { SidebarButton } from '../../molecules/SidebarButton';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

interface SidebarMapActionsProps {
   isCollapsed: boolean;
   saveMapToDrawer: () => void;
   saveMapAsToDrawer: () => void;
   onExportMap: () => void;
   mapImportInputRef: RefObject<HTMLInputElement | null>;
   mapUpdateInputRef: RefObject<HTMLInputElement | null>;
}

// The MAP cluster: the map save/export/import/update actions plus the View/Edit mode toggle (shared tree-wide
// off the store's `viewLocked`). Save is a reference reconcile, Save-As deep-copies the tree; both go through
// the shared save hook so the sidebar and command palette can't drift.
export function SidebarMapActions({ isCollapsed, saveMapToDrawer, saveMapAsToDrawer, onExportMap, mapImportInputRef, mapUpdateInputRef }: SidebarMapActionsProps) {
   const { t } = useTranslation();
   const viewLocked = useMapStore((state) => state.viewLocked);
   const { toggleMapMode } = useMapActions();

   return (
      <>
         <motion.section layout transition={{ duration: 0.2 }} className={cn(
            "flex flex-col items-center gap-2 py-2 bg-popover border-b border-border",
            isCollapsed ? "px-0" : "px-2"
         )}>
            <SidebarButton
               isCollapsed={isCollapsed}
               onClick={toggleMapMode}
               variant={viewLocked ? 'default' : 'secondary'}
               Icon={viewLocked ? Eye : Pencil}
               data-tutorial="map-mode-toggle"
            >
               {viewLocked ? t('WorkspacePage.SidebarMenu.mapViewMode') : t('WorkspacePage.SidebarMenu.editMode')}
            </SidebarButton>
         </motion.section>

         <motion.section layout transition={{ duration: 0.2 }} className={cn(
            "flex flex-col items-center gap-2 p-2 bg-popover border-b border-border"
         )}>
            <SidebarButton isCollapsed={isCollapsed} onClick={saveMapToDrawer} Icon={Save}>
               {t('WorkspacePage.SidebarMenu.saveMapToDrawer')}
            </SidebarButton>
            <SidebarButton isCollapsed={isCollapsed} onClick={saveMapAsToDrawer} Icon={SaveAll}>
               {t('WorkspacePage.SidebarMenu.saveMapToDrawerAs')}
            </SidebarButton>
            <SidebarButton isCollapsed={isCollapsed} onClick={onExportMap} Icon={Upload}>
               {t('WorkspacePage.SidebarMenu.exportMap')}
            </SidebarButton>
            <SidebarButton isCollapsed={isCollapsed} onClick={() => mapImportInputRef.current?.click()} Icon={Download}>
               {t('WorkspacePage.SidebarMenu.importMap')}
            </SidebarButton>
            <SidebarButton isCollapsed={isCollapsed} onClick={() => mapUpdateInputRef.current?.click()} Icon={RefreshCw}>
               {t('WorkspacePage.SidebarMenu.updateMap')}
            </SidebarButton>
         </motion.section>
      </>
   );
}
