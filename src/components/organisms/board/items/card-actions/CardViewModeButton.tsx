// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { ViewModeIcon } from '@/components/molecules/ToolbarHandle';
import { CardActionControl } from './CardActionControl';
import type { CardActionVariant } from './CardActionControl';

// -- Store Imports --
import { useCharacterActions } from '@/lib/stores/characterStore';

// -- Type Imports --
import type { CardViewMode } from '@/lib/types/character';

interface CardViewModeButtonProps {
   cardId: string;
   viewMode?: CardViewMode | null;
   variant?: CardActionVariant;
   /** Replaces the host-store update, for a host that keeps the card's view mode to itself. */
   onChange?: (next: CardViewMode) => void;
}

/** Toggles the card between flip and side-by-side via the host store; persists into the host's copy of the card. */
export function CardViewModeButton({ cardId, viewMode, variant = 'toolbar', onChange }: CardViewModeButtonProps) {
   const { t } = useTranslation();
   const { updateCardViewMode } = useCharacterActions();
   // The board is 2-state only (no global); an unset mode reads and toggles as flip.
   const current: CardViewMode = viewMode === 'SIDE_BY_SIDE' ? 'SIDE_BY_SIDE' : 'FLIP';
   const next: CardViewMode = current === 'FLIP' ? 'SIDE_BY_SIDE' : 'FLIP';
   // The toolbar tooltip names the current mode; a menu item names the mode it switches to.
   const label = variant === 'menu'
      ? (next === 'SIDE_BY_SIDE' ? t('ElementWindow.viewMode.sideBySide') : t('ElementWindow.viewMode.flip'))
      : (current === 'SIDE_BY_SIDE' ? t('Tooltips.ViewMode.SideBySide') : t('Tooltips.ViewMode.Flipping'));
   return (
      <CardActionControl
         variant={variant}
         icon={<ViewModeIcon mode={current} />}
         label={label}
         onActivate={() => (onChange ? onChange(next) : updateCardViewMode(cardId, next))}
      />
   );
}
