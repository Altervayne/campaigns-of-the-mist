// -- React Imports --
import type { NamedExoticComponent, RefAttributes } from 'react';

// -- Component Imports --
import { LegendsThemeCard } from '@/components/organisms/cards/LegendsThemeCard';
import { CityThemeCard } from '@/components/organisms/cards/CityThemeCard';
import { OtherscapeThemeCard } from '@/components/organisms/cards/OtherscapeThemeCard';
import { HeroCard } from '@/components/organisms/cards/HeroCard';
import { RiftCard } from '@/components/organisms/cards/RiftCard';
import { OtherscapeCharacterCard } from '@/components/organisms/cards/OtherscapeCharacterCard';
import { ImageCard } from '@/components/organisms/cards/ImageCard';
import { ChallengeCard } from '@/components/organisms/cards/ChallengeCard';
import { CityChallengeCard } from '@/components/organisms/cards/CityChallengeCard';

// -- Type Imports --
import type { DraggableAttributes } from '@dnd-kit/core';
import type { SyntheticListenerMap } from '@dnd-kit/core/dist/hooks/utilities';
import type { Card as CardData } from '@/lib/types/character';
import type { GameSystem, GeneralItemType } from '@/lib/types/drawer';
import type { MentionSegment } from '@/lib/challenge/parseMentions';



/**
 * The common prop surface shared by every card organism. Each surface passes
 * CardRenderer a subset of these.
 */
export interface CardComponentProps {
   card: CardData;
   isEditing?: boolean;
   isSnapshot?: boolean;
   isDrawerPreview?: boolean;
   /** Live, interactive board embed: native size, no card chrome (the board toolbar carries the actions), FLIP only. */
   isBoardEmbed?: boolean;
   // Mobile-relevant optional props accepted by the card organisms: `isMobile`
   // flags mobile rendering tweaks, `useVerticalStack` stacks card sections
   // vertically for narrow viewports (used by the mobile card carousel).
   isMobile?: boolean;
   useVerticalStack?: boolean;
   dragAttributes?: DraggableAttributes;
   dragListeners?: SyntheticListenerMap;
   onEditCard?: () => void;
   onExport?: () => void;
   /** Tapped-mention handler; only the Challenge Card reads it (board embed routes it to the board). */
   onMentionClick?: (segment: MentionSegment) => void;
   /** Board embed only: whether the item is in its Expanded display mode - the Challenge Card then
    *  renders its landscape sheet in place of the flip card (from the persisted `card.expanded`). */
   isExpanded?: boolean;
}

export type CardComponent = NamedExoticComponent<CardComponentProps & RefAttributes<HTMLDivElement>>;

/**
 * Resolves a card's type and game to its concrete card organism component.
 *
 * The one type-and-game-to-component mapping. Every surface draws a card through
 * CardRenderer, which calls this and shows the placeholder when the combination has
 * no renderer (null).
 *
 * Note: LOADOUT_THEME resolves only for Otherscape - loadout themes exist only in
 * that game.
 */
export function resolveCardComponent(cardType: GeneralItemType, game: GameSystem): CardComponent | null {
   if (cardType === 'CHARACTER_THEME' || cardType === 'GROUP_THEME') {
      if (game === 'LEGENDS') return LegendsThemeCard;
      if (game === 'CITY_OF_MIST') return CityThemeCard;
      if (game === 'OTHERSCAPE') return OtherscapeThemeCard;
   }
   if (cardType === 'LOADOUT_THEME') {
      if (game === 'OTHERSCAPE') return OtherscapeThemeCard;
   }
   if (cardType === 'CHARACTER_CARD') {
      if (game === 'LEGENDS') return HeroCard;
      if (game === 'CITY_OF_MIST') return RiftCard;
      if (game === 'OTHERSCAPE') return OtherscapeCharacterCard;
   }
   if (cardType === 'CHALLENGE_CARD') {
      // LitM + Otherscape share one game-aware component; City of Mist is genuinely its own shape.
      if (game === 'LEGENDS' || game === 'OTHERSCAPE') return ChallengeCard;
      if (game === 'CITY_OF_MIST') return CityChallengeCard;
   }
   // Portraits are game-agnostic: the same renderer for every game.
   if (cardType === 'IMAGE_CARD') return ImageCard;
   return null;
}
