// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { resolveCardComponent } from '@/components/organisms/cards/resolveCardComponent';
import { StatusTrackerCard } from '@/components/organisms/trackers/StatusTracker';
import { StoryTagTrackerCard } from '@/components/organisms/trackers/StoryTagTracker';
import { StoryThemeTrackerCard } from '@/components/organisms/trackers/StoryThemeTracker';
import { EmbeddedFallback } from '@/components/organisms/board/items/EmbeddedItem';

// -- Type Imports --
import type { MentionSegment } from '@/lib/challenge/parseMentions';
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { Card, Tracker } from '@/lib/types/character';

interface DrawerEmbedElementProps {
   /** The card or tracker as it should show, display state included. */
   data: Card | Tracker;
   isEditing: boolean;
   /** The element's footprint; the box pins it so the window's computed size always holds it. */
   footprint: WindowSize;
   /** Tapped-mention handler of a challenge card; without it a tapped mention is inert. */
   onMentionClick?: (segment: MentionSegment) => void;
}

/**
 * Renders a window's card or tracker as its real component in board-embed mode: no sheet chrome, the card's
 * own view mode. A drawer window passes no mention handler, so a tapped mention is inert instead of minting
 * onto whichever store the context holds.
 */
export function DrawerEmbedElement({ data, isEditing, footprint, onMentionClick }: DrawerEmbedElementProps) {
   return (
      <div className="shrink-0" style={{ width: footprint.width, height: footprint.height }}>
         {'trackerType' in data
            ? <EmbedTracker tracker={data} isEditing={isEditing} />
            : <EmbedCard card={data} isEditing={isEditing} onMentionClick={onMentionClick} />}
      </div>
   );
}

function EmbedTracker({ tracker, isEditing }: { tracker: Tracker; isEditing: boolean }) {
   const { t } = useTranslation();
   if (tracker.trackerType === 'STATUS') return <StatusTrackerCard tracker={tracker} isBoardEmbed isEditing={isEditing} />;
   if (tracker.trackerType === 'STORY_TAG') return <StoryTagTrackerCard tracker={tracker} isBoardEmbed isEditing={isEditing} />;
   if (tracker.trackerType === 'STORY_THEME') return <StoryThemeTrackerCard tracker={tracker} isBoardEmbed isEditing={isEditing} />;
   return <EmbeddedFallback label={t('BoardView.embeddedUnavailable')} />;
}

function EmbedCard({ card, isEditing, onMentionClick }: { card: Card; isEditing: boolean; onMentionClick?: (segment: MentionSegment) => void }) {
   const { t } = useTranslation();
   const Component = resolveCardComponent(card.cardType, card.details.game);
   if (!Component) return <EmbeddedFallback label={t('BoardView.embeddedUnavailable')} />;
   // `resolveCardComponent` returns one of the stable module-level organisms (same as the board's card item).
   // eslint-disable-next-line react-hooks/static-components
   return <Component card={card} isBoardEmbed isEditing={isEditing} isExpanded={card.expanded === true} onMentionClick={onMentionClick} />;
}
