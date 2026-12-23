// -- Utils Imports --
import { challengePaletteClass, cityChallengePaletteClass } from '@/lib/cards/challengeCardFactories';
import { getCardTypeClass } from '@/lib/utils/character';
import { plainText } from '@/lib/utils/plainText';
import { CARD_ITEM_TYPES } from './windowDisplayState';

// -- Type Imports --
import type { EmbedSlot } from '@/lib/board/useEmbedCharacterStore';
import type { Card, ChallengeDetails } from '@/lib/types/character';
import type { GeneralItemType } from '@/lib/types/drawer';

/** The synthetic-character slot a drawer card or tracker lives in, or null for any other item type. */
export function drawerEmbedSlot(type: GeneralItemType): EmbedSlot | null {
   if (CARD_ITEM_TYPES.has(type)) return 'cards';
   if (type === 'STATUS_TRACKER') return 'statuses';
   if (type === 'STORY_TAG_TRACKER') return 'storyTags';
   if (type === 'STORY_THEME_TRACKER') return 'storyThemes';
   return null;
}

/** Whether a drawer item type has a window body: a card or tracker, a journal, or a roll table. */
export function hasDrawerWindowBody(type: GeneralItemType): boolean {
   return drawerEmbedSlot(type) !== null || type === 'JOURNAL' || type === 'ROLL_TABLE';
}

function themeSlug(card: Card): string {
   return plainText((card.details as { themeType?: string }).themeType).toLowerCase().replace(/\s+/g, '-');
}

/**
 * The card-type class whose header tint the window's kind square takes: the same palette class the card's
 * own component applies to its shell. Undefined when the card has none (the square stays neutral).
 */
export function cardHeaderTintClass(card: Card): string | undefined {
   if (!card.details) return undefined;
   const game = card.details.game;
   switch (card.cardType) {
      case 'CHALLENGE_CARD': {
         const details = card.details as ChallengeDetails;
         return details.game === 'CITY_OF_MIST' ? cityChallengePaletteClass(details.primaryType) : challengePaletteClass(details.game);
      }
      case 'IMAGE_CARD':
         return 'card-type-image';
      case 'CHARACTER_CARD':
         if (game === 'LEGENDS') return 'card-type-hero';
         if (game === 'CITY_OF_MIST') return 'card-type-mythos-com';
         if (game === 'OTHERSCAPE') return 'card-type-character-os';
         return undefined;
      case 'CHARACTER_THEME':
         if (game === 'LEGENDS') return getCardTypeClass(themeSlug(card));
         if (game === 'CITY_OF_MIST') return `card-type-${themeSlug(card)}-com`;
         if (game === 'OTHERSCAPE') return `card-type-${themeSlug(card)}-otherscape`;
         return undefined;
      case 'GROUP_THEME':
         if (game === 'LEGENDS') return 'card-type-fellowship';
         if (game === 'CITY_OF_MIST') return 'card-type-crew-com';
         if (game === 'OTHERSCAPE') return 'card-type-crew-otherscape';
         return undefined;
      case 'LOADOUT_THEME':
         return 'card-type-loadout-otherscape';
      default:
         return undefined;
   }
}
