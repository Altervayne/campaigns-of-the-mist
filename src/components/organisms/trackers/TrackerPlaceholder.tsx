// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';

// -- Icon Imports --
import { Trash2 } from 'lucide-react';

// -- Component Imports --
import { DamagedItemPanel } from '@/components/molecules/DamagedItemPanel';
import { ToolbarHandle } from '@/components/molecules/ToolbarHandle';

// -- Store and Hook Imports --
import { useCharacterActions } from '@/lib/stores/characterStore';
import { useAppSettingsStore } from '@/lib/stores/appSettingsStore';
import { useToolbarReveal } from '@/hooks/toolbarReveal';

// -- Utils Imports --
import { EMBEDDED_TRACKER_SIZES } from '@/lib/board/embedDrawerItem';

// -- Type Imports --
import type { DraggableAttributes } from '@dnd-kit/core';
import type { SyntheticListenerMap } from '@dnd-kit/core/dist/hooks/utilities';
import type { Tracker } from '@/lib/types/character';

/** The height of a story theme in a drawer preview (`h-30`); the other trackers keep their own. */
const THEME_PREVIEW_HEIGHT = 120;

interface TrackerPlaceholderProps {
   /** The kind of tracker it stands in for, taken from the component and never from the damaged record. */
   kind: Tracker['trackerType'];
   tracker: Tracker;
   isEditing?: boolean;
   isDrawerPreview?: boolean;
   isBoardEmbed?: boolean;
   dragAttributes?: DraggableAttributes;
   dragListeners?: SyntheticListenerMap;
   onExport?: () => void;
}

/**
 * Stands in for a tracker that cannot be drawn. On the sheet it keeps the tracker's handle and its delete,
 * shown when the tracker would show them; everywhere else the surface around it carries the actions.
 */
export function TrackerPlaceholder({ kind, tracker, isEditing = false, isDrawerPreview = false, isBoardEmbed = false, dragAttributes, dragListeners, onExport }: TrackerPlaceholderProps) {
   const { t } = useTranslation();
   const { removeStatus, removeStoryTag, removeStoryTheme } = useCharacterActions();
   const { isRevealed, revealHandlers } = useToolbarReveal(tracker.id, isDrawerPreview);
   const isTrackersAlwaysEditable = useAppSettingsStore((state) => state.isTrackersAlwaysEditable);
   const isEffectivelyEditing = isEditing || isTrackersAlwaysEditable;
   const isOnSheet = !isDrawerPreview && !isBoardEmbed;

   const remove = { STATUS: removeStatus, STORY_TAG: removeStoryTag, STORY_THEME: removeStoryTheme }[kind];
   const size = EMBEDDED_TRACKER_SIZES[kind];

   return (
      <motion.div {...revealHandlers} className="relative">
         {isOnSheet && (
            <ToolbarHandle
               isEditing={isEffectivelyEditing}
               isHovered={isRevealed}
               cardTheme=""
               dragAttributes={dragAttributes}
               dragListeners={dragListeners}
               onExport={onExport}
               side="top"
            />
         )}
         <DamagedItemPanel
            name={tracker.name}
            isCompact
            className="relative z-0"
            style={{ width: size.width, height: isDrawerPreview && kind === 'STORY_THEME' ? THEME_PREVIEW_HEIGHT : size.height }}
            action={isOnSheet && isEffectivelyEditing && (
               <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('Toolbelt.delete')}
                  className="h-8 w-8 shrink-0 cursor-pointer text-destructive"
                  onClick={() => remove(tracker.id)}
               >
                  <Trash2 className="h-5 w-5" />
               </Button>
            )}
         />
      </motion.div>
   );
}
