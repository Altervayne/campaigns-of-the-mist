// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Store Imports --
import { useCharacterActions } from '@/lib/stores/characterStore';

// -- Utils Imports --
import { cardEditDialogKind } from '@/lib/elementWindow/cardEditDialogKind';

// -- Type Imports --
import type { Card } from '@/lib/types/character';
import type { CreateCardOptions } from '@/lib/types/creation';

export interface WindowCardEditDialogsState {
   /** The theme card being edited in the card dialog, or null when it is closed. */
   themeCard: Card | null;
   /** The challenge card being edited in its editor, or null when it is closed. */
   challengeCard: Card | null;
   /** Opens the card's details dialog; a card without one is ignored. */
   open: (card: Card) => void;
   closeTheme: () => void;
   closeChallenge: () => void;
   confirmTheme: (options: CreateCardOptions, cardId?: string) => void;
}

/**
 * The details dialogs of a card window, held in the window's own state: the sheet's card dialog state is
 * global and would open the page's dialog instead. Commits go through the character store in context, so
 * they land on the character that owns the card.
 */
export function useWindowCardEditDialogs(): WindowCardEditDialogsState {
   const { t } = useTranslation();
   const { updateCardDetails } = useCharacterActions();
   const [themeCard, setThemeCard] = useState<Card | null>(null);
   const [challengeCard, setChallengeCard] = useState<Card | null>(null);

   const open = (card: Card) => {
      const kind = cardEditDialogKind(card);
      if (kind === 'challenge') setChallengeCard(card);
      if (kind === 'theme') setThemeCard(card);
   };

   const confirmTheme = (options: CreateCardOptions, cardId?: string) => {
      if (!cardId) return;
      updateCardDetails(cardId, { themebook: options.themebook, themeType: options.themeType });
      toast.success(t('Notifications.card.updated'));
   };

   return {
      themeCard,
      challengeCard,
      open,
      closeTheme: () => setThemeCard(null),
      closeChallenge: () => setChallengeCard(null),
      confirmTheme,
   };
}
