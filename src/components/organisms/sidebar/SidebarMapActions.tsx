// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Icon Imports --
import { Eye, Pencil } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Component Imports --
import { SidebarButton } from '../../molecules/SidebarButton';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// The MAP cluster: the View/Edit mode toggle. Per-map, shared tree-wide off the store's `viewLocked`; the
// gating all keys off `editable` elsewhere, so this only relocates the control the map chrome used to float.
export function SidebarMapActions({ isCollapsed }: { isCollapsed: boolean }) {
   const { t } = useTranslation();
   const viewLocked = useMapStore((state) => state.viewLocked);
   const { toggleMapMode } = useMapActions();

   return (
      <motion.section layout transition={{ duration: 0.2 }} className={cn(
         "flex flex-col items-center gap-2 py-2 bg-popover border-b border-border",
         isCollapsed ? "px-0" : "px-2"
      )}>
         <SidebarButton
            isCollapsed={isCollapsed}
            onClick={toggleMapMode}
            variant={viewLocked ? 'default' : 'secondary'}
            Icon={viewLocked ? Eye : Pencil}
         >
            {viewLocked ? t('WorkspacePage.SidebarMenu.mapViewMode') : t('WorkspacePage.SidebarMenu.editMode')}
         </SidebarButton>
      </motion.section>
   );
}
