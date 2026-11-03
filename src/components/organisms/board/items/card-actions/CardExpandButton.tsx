// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Maximize2, Minimize2 } from 'lucide-react';

// -- Component Imports --
import { CardActionControl } from './CardActionControl';
import type { CardActionVariant } from './CardActionControl';

// -- Store Imports --
import { useCharacterActions } from '@/lib/stores/characterStore';

interface CardExpandButtonProps {
   cardId: string;
   isExpanded: boolean;
   variant?: CardActionVariant;
   /** Replaces the host-store update, for a host that keeps the display mode to itself. */
   onChange?: (expanded: boolean) => void;
}

/**
 * Toggles the challenge card's display mode between Card and Expanded via the host store; the new `expanded`
 * flag syncs into the host's copy of the card. Maximize2 expands, Minimize2 collapses - mirroring how the flip /
 * view-mode controls toggle a card's presentation.
 */
export function CardExpandButton({ cardId, isExpanded, variant = 'toolbar', onChange }: CardExpandButtonProps) {
   const { t } = useTranslation();
   const { setCardExpanded } = useCharacterActions();
   const label = isExpanded ? t('BoardView.collapseEmbed') : t('BoardView.expandEmbed');
   return (
      <CardActionControl
         variant={variant}
         icon={isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
         label={label}
         active={isExpanded}
         onActivate={() => (onChange ? onChange(!isExpanded) : setCardExpanded(cardId, !isExpanded))}
      />
   );
}
