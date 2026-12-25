// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Icon Imports --
import { FolderSearch } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Component Imports --
import { Scroller } from '@/components/ui/Scroller';
import { SidebarButton } from '../molecules/SidebarButton';
import { SidebarHeader } from './sidebar/SidebarHeader';
import { SidebarSubmenuToggles } from './sidebar/SidebarSubmenuToggles';
import { SidebarKindActions } from './sidebar/SidebarKindActions';
import { SidebarMainMenuActions } from './sidebar/SidebarMainMenuActions';
import { SidebarBottomActions } from './sidebar/SidebarBottomActions';
import { SidebarUpdateDialogs } from './sidebar/SidebarUpdateDialogs';

// -- Store and Hook Imports --
import { useTabManagerActions } from '@/lib/character/tabManagerStore';
import { useFindInDrawer } from '@/hooks/useFindInDrawer';
import { useFilePicker } from '@/hooks/sidebar/useFilePicker';
import { useSidebarBindings } from '@/hooks/sidebar/useSidebarBindings';

// -- Constants --
import { ACTIVE_WINDOW_KIND } from '@/lib/character/activeWindow';

// -- Type Imports --
import type { ActiveWindow } from '@/lib/character/activeWindow';



interface SidebarMenuProps {
   isEditing: boolean;
   isDrawerOpen: boolean;
   isCollapsed: boolean;
   activeWindow: ActiveWindow;
   /** The active workspace's saved drawer item id (null = unsaved / menu); gates the Find-in-Drawer button. */
   findInDrawerItemId: string | null;
   onExportNoteMarkdown: () => void;
   onImportNoteMarkdownFile: (file: File) => Promise<void>;
   onToggleEditing: () => void;
   onToggleDrawer: () => void;
   onToggleCollapse: () => void;
   onOpenSettings: () => void;
   onOpenWhatsNew: () => void;
   onOpenHelp: () => void;
}

export function SidebarMenu({ isEditing, isDrawerOpen, isCollapsed, activeWindow, findInDrawerItemId, onExportNoteMarkdown, onImportNoteMarkdownFile, onToggleEditing, onToggleDrawer, onToggleCollapse, onOpenSettings, onOpenWhatsNew, onOpenHelp }: SidebarMenuProps) {
   const { t } = useTranslation();
   const activeKind = ACTIVE_WINDOW_KIND[activeWindow];

   // One standardized Find-in-Drawer affordance for every workspace: shown only when the active one is saved.
   const { canFindInDrawer, findInDrawer } = useFindInDrawer(findInDrawerItemId);

   const { deactivate } = useTabManagerActions();

   const { inputRef, onChange, pickFile } = useFilePicker();
   const { bindings, importWorkspace, dialogs } = useSidebarBindings({ pickFile, isEditing, onToggleEditing, onExportNoteMarkdown, onImportNoteMarkdownFile });

   const handleOpenMenu = () => {
      // Show the main menu but keep every open tab and its live instance; this is a
      // view switch, not a close.
      deactivate();
   };



   return (
      <aside
         data-tutorial="sidebar-menu"
         className={cn(
            "hidden md:flex flex-col bg-card pt-2 border-r-2 border-border space-y-4 ease-in-out overflow-hidden",
            isCollapsed ? "w-16 items-center" : "w-60"
         )}
         style={{
            // The rail opens immediately but waits to CLOSE until the buttons have collapsed to one line
            // (the height-collapse, 200ms) - otherwise it would clip the still-wide buttons mid-collapse.
            transitionProperty: 'width',
            transitionDuration: '300ms',
            transitionTimingFunction: 'ease-in-out',
            transitionDelay: isCollapsed ? '200ms' : '0ms',
         }}
      >
         <div className="flex flex-col justify-between w-full h-full">
            <SidebarHeader isCollapsed={isCollapsed} activeWindow={activeWindow} onToggleCollapse={onToggleCollapse} />

            {/* Context-specific scrollable buttons */}
            <Scroller slim={isCollapsed} className="grow w-full min-h-0" viewportClassName="overscroll-contain">
             <div className="flex flex-col w-full">
               <SidebarSubmenuToggles isCollapsed={isCollapsed} isDrawerOpen={isDrawerOpen} onToggleDrawer={onToggleDrawer} />

               {/* Standardized across every workspace (always this slot, by the Drawer toggle): jump to the
                   active workspace's saved drawer entry. Absent when the workspace is unsaved. */}
               {canFindInDrawer && (
                  <motion.section layout transition={{ duration: 0.2 }} className={cn(
                     "flex flex-col items-center gap-2 py-2 bg-popover border-b border-border",
                     isCollapsed ? "px-0" : "px-2"
                  )}>
                     <SidebarButton isCollapsed={isCollapsed} onClick={findInDrawer} Icon={FolderSearch}>
                        {t('Common.findInDrawer')}
                     </SidebarButton>
                  </motion.section>
               )}

               {activeKind
                  ? <SidebarKindActions key={activeKind} kind={activeKind} isCollapsed={isCollapsed} bindings={bindings[activeKind] ?? {}} />
                  : <SidebarMainMenuActions isCollapsed={isCollapsed} onImportWorkspace={importWorkspace} />
               }
             </div>
            </Scroller>

            <SidebarBottomActions
               isCollapsed={isCollapsed}
               isOnMenu={activeKind === null}
               onOpenMenu={handleOpenMenu}
               onOpenSettings={onOpenSettings}
               onOpenWhatsNew={onOpenWhatsNew}
               onOpenHelp={onOpenHelp}
            />

            <input type="file" ref={inputRef} onChange={onChange} className="hidden" />
         </div>



         <SidebarUpdateDialogs dialogs={dialogs} />
      </aside>
   );
}
