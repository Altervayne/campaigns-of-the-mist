// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { RefreshCw } from 'lucide-react';

// -- Component Imports --
import { CardActionControl } from './CardActionControl';
import type { CardActionVariant } from './CardActionControl';

// -- Store Imports --
import { useCharacterActions } from '@/lib/stores/characterStore';

interface CardFlipButtonProps {
   cardId: string;
   variant?: CardActionVariant;
   /** Replaces the host-store flip, for a host that keeps the card's side to itself. */
   onFlip?: () => void;
}

/** Flips the card via the host store; the new `isFlipped` syncs into the host's copy of the card. */
export function CardFlipButton({ cardId, variant = 'toolbar', onFlip }: CardFlipButtonProps) {
   const { t } = useTranslation();
   const { flipCard } = useCharacterActions();
   return (
      <CardActionControl
         variant={variant}
         icon={<RefreshCw className="h-4 w-4" />}
         label={t('BoardView.flipEmbed')}
         onActivate={() => (onFlip ? onFlip() : flipCard(cardId))}
      />
   );
}
