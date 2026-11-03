// -- Type Imports --
import type { Card } from '@/lib/types/character';

/** The dialog that edits a card's details: the challenge editor, the theme card dialog, or none. */
export type CardEditDialogKind = 'challenge' | 'theme' | null;

/**
 * Which details dialog a card has, by the same rule as the sheet's edit button: a challenge card opens its
 * editor; a character theme opens the theme card dialog (themebook and theme type). Group, loadout,
 * character and portrait cards have none.
 */
export function cardEditDialogKind(card: Card): CardEditDialogKind {
   if (card.cardType === 'CHALLENGE_CARD') return 'challenge';
   if (card.cardType === 'CHARACTER_THEME') return 'theme';
   return null;
}
