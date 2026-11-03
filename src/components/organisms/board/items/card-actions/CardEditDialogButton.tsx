// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { PencilRuler } from 'lucide-react';

// -- Component Imports --
import { ChallengeCardEditor } from '@/components/organisms/dialogs/ChallengeCardEditor';
import { CardActionControl } from './CardActionControl';
import type { CardActionVariant } from './CardActionControl';

// -- Type Imports --
import type { Card as CardData } from '@/lib/types/character';

interface CardEditDialogButtonProps {
   card: CardData;
   variant?: CardActionVariant;
   disabled?: boolean;
   /**
    * Opens an editor the host renders itself. A menu unmounts its items when it closes, which would take a
    * dialog owned here down with it, so a menu host passes this and keeps the dialog outside the menu.
    */
   onOpen?: () => void;
}

/**
 * Opens the full {@link ChallengeCardEditor} dialog for a challenge card - the same editor the sheet uses, a
 * third edit affordance beside the inline-edit pencil and the Expand toggle. It renders inside the host-store
 * provider, so its `updateCardTitle` / `updateCardDetails` commits land on that store and sync back to the
 * host's copy of the card, exactly like inline edits.
 */
export function CardEditDialogButton({ card, variant = 'toolbar', disabled = false, onOpen }: CardEditDialogButtonProps) {
   const { t } = useTranslation();
   const [isOpen, setIsOpen] = useState(false);
   return (
      <>
         <CardActionControl
            variant={variant}
            icon={<PencilRuler className="h-4 w-4" />}
            label={t('BoardView.editChallengeCard')}
            disabled={disabled}
            onActivate={() => (onOpen ? onOpen() : setIsOpen(true))}
         />
         {!onOpen && <ChallengeCardEditor isOpen={isOpen} onOpenChange={setIsOpen} card={isOpen ? card : null} modal />}
      </>
   );
}
