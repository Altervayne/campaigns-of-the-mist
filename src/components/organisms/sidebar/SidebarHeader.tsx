// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Icon Imports --
import { PanelLeftOpen, PanelLeftClose } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Component Imports --
import { CharacterUndoRedoControls } from '../../molecules/CharacterUndoRedoControls';
import { BoardUndoRedoControls } from '../../molecules/BoardUndoRedoControls';
import { NoteUndoRedoControls } from '../../molecules/NoteUndoRedoControls';
import { PdfUndoRedoControls } from '../../molecules/PdfUndoRedoControls';
import { MapUndoRedoControls } from '../../molecules/MapUndoRedoControls';

// -- Constants --
import { ACTIVE_WINDOW_KIND } from '@/lib/character/activeWindow';

// -- Type Imports --
import type { ComponentType } from 'react';
import type { ActiveWindow } from '@/lib/character/activeWindow';
import type { TabType } from '@/lib/character/tabManagerStore';

/** The undo/redo control of each kind of tab. */
const UNDO_REDO_CONTROLS: Record<TabType, ComponentType<{ isCollapsed: boolean }>> = {
   character: CharacterUndoRedoControls,
   board: BoardUndoRedoControls,
   note: NoteUndoRedoControls,
   pdf: PdfUndoRedoControls,
   map: MapUndoRedoControls,
};

interface SidebarHeaderProps {
   isCollapsed: boolean;
   activeWindow: ActiveWindow;
   onToggleCollapse: () => void;
}

// The rail header: title + collapse toggle, then the context undo/redo control of the active kind of tab
// (a PDF's control drives its annotation history).
export function SidebarHeader({ isCollapsed, activeWindow, onToggleCollapse }: SidebarHeaderProps) {
   const { t } = useTranslation();
   const activeKind = ACTIVE_WINDOW_KIND[activeWindow];
   const UndoRedoControls = activeKind && UNDO_REDO_CONTROLS[activeKind];

   return (
      <motion.section layout transition={{ duration: 0.2 }} className="w-full">
         <motion.div layout className={cn(
            "flex w-full items-center px-2",
            isCollapsed ? "justify-center" : "justify-between",
            activeKind === null && "pb-2 border-b-2 border-border"
         )}>
            {!isCollapsed && <h2 className="text-lg font-bold">{t('WorkspacePage.SidebarMenu.sidebarTitle')}</h2>}

            <div data-tutorial="menu-collapse-button" onClick={onToggleCollapse} className="rounded p-2 hover:bg-muted cursor-pointer">
               {isCollapsed ? <PanelLeftOpen className="h-6 w-6" /> : <PanelLeftClose className="h-6 w-6" />}
            </div>
         </motion.div>

         { UndoRedoControls &&
            <div className="py-2 border-b-2 border-border">
               <UndoRedoControls isCollapsed={isCollapsed} />
            </div>
         }
      </motion.section>
   );
}
