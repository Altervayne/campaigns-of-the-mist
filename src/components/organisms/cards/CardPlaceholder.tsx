// -- React Imports --
import { forwardRef } from 'react';

// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Component Imports --
import { DamagedItemPanel } from '@/components/molecules/DamagedItemPanel';
import { ToolbarHandle } from '@/components/molecules/ToolbarHandle';

// -- Store and Hook Imports --
import { useCharacterActions } from '@/lib/stores/characterStore';
import { useAppSettingsStore } from '@/lib/stores/appSettingsStore';
import { useToolbarReveal } from '@/hooks/toolbarReveal';

// -- Utils Imports --
import { EMBEDDED_CARD_SIZE } from '@/lib/board/embedDrawerItem';
import { drawerEmbedFootprint } from '@/lib/elementWindow/elementWindowSize';

// -- Type Imports --
import type { CSSProperties } from 'react';
import type { CardComponentProps } from '@/components/organisms/cards/resolveCardComponent';
import type { CardViewMode } from '@/lib/types/character';

/** The gap between the two faces of a vertically stacked card (`gap-2`). */
const STACK_GAP = 8;
/** The height of a card in a drawer preview (`h-30`). */
const PREVIEW_HEIGHT = 120;

/** An expanded challenge fills the box around it; no other card has that mode. */
const fillsItsBox = ({ card, isExpanded }: CardComponentProps) => isExpanded === true && card.cardType === 'CHALLENGE_CARD';

/** The box the card would have filled, so the space around it stays as it was. */
function cardFootprint(props: CardComponentProps, viewMode: CardViewMode): CSSProperties {
   const { card, isSnapshot, isDrawerPreview, isMobile, useVerticalStack } = props;
   if (fillsItsBox(props)) return { width: '100%', height: '100%' };
   if (isDrawerPreview) return { width: EMBEDDED_CARD_SIZE.width, height: PREVIEW_HEIGHT };

   const size = drawerEmbedFootprint(card.cardType, card, { isFlipped: false, expanded: false, viewMode: isSnapshot ? 'FLIP' : viewMode });
   if (card.cardType === 'IMAGE_CARD') {
      return isMobile ? { width: EMBEDDED_CARD_SIZE.width, aspectRatio: `${size.width} / ${size.height}` } : size;
   }
   if (useVerticalStack && viewMode === 'SIDE_BY_SIDE' && !isSnapshot) {
      return { width: EMBEDDED_CARD_SIZE.width, height: 2 * EMBEDDED_CARD_SIZE.height + STACK_GAP };
   }
   return size;
}

/**
 * Stands in for a card that cannot be drawn. On the sheet it keeps the card's handle, with drag, export and
 * the delete a card of its type offers; everywhere else the surface around it carries the actions.
 */
export const CardPlaceholder = forwardRef<HTMLDivElement, CardComponentProps>((props, ref) => {
   const { card, isEditing = false, isSnapshot, isDrawerPreview, isBoardEmbed, dragAttributes, dragListeners, onExport } = props;
   const { deleteCard } = useCharacterActions();
   const { isRevealed, revealHandlers } = useToolbarReveal(card.id, isDrawerPreview);
   const globalViewMode = useAppSettingsStore((state): CardViewMode => (state.isSideBySideView ? 'SIDE_BY_SIDE' : 'FLIP'));
   const viewMode = card.viewMode || (isBoardEmbed ? 'FLIP' : globalViewMode);

   return (
      <motion.div ref={ref} {...revealHandlers} className={fillsItsBox(props) ? 'relative h-full w-full' : 'relative'}>
         {!isDrawerPreview && !isBoardEmbed && !isSnapshot && (
            <ToolbarHandle
               isEditing={isEditing}
               isHovered={isRevealed}
               cardTheme=""
               dragAttributes={dragAttributes}
               dragListeners={dragListeners}
               onExport={onExport}
               // A sheet always holds its character card, so only the others can be deleted.
               onDelete={card.cardType === 'CHARACTER_CARD' ? undefined : () => deleteCard(card.id)}
            />
         )}
         <DamagedItemPanel name={card.title} style={cardFootprint(props, viewMode)} className="relative z-0" />
      </motion.div>
   );
});
CardPlaceholder.displayName = 'CardPlaceholder';
