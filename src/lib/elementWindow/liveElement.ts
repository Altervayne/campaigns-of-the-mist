// -- Utils Imports --
import { resolveSheetItems } from '@/lib/character/sheetLayout';
import { deriveCardTitle, deriveJournalTitle } from '@/lib/utils/character';
import { plainText } from '@/lib/utils/plainText';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { ElementAddress, TrackerSlot } from './elementAddress';
import type { Journal } from '@/lib/types/board';
import type { Card, Character, Tracker } from '@/lib/types/character';
import type { GameSystem, GeneralItemType } from '@/lib/types/drawer';

/*
 * A live element is a card, tracker or journal of an open character, shown in a window bound to that
 * character's own store. These helpers find it by address in the character, name it, and list every one a
 * character holds, without touching any store.
 */

/** The address of a character's own card, tracker or journal. */
export type LiveElementAddress = Extract<ElementAddress, { kind: 'characterCard' | 'characterTracker' | 'characterJournal' }>;

/** The record a live window shows. */
export type LiveElement = Card | Tracker | Journal;

/** One element a character holds, with the address its window opens under. */
export interface LiveElementTarget {
   address: LiveElementAddress;
   element: LiveElement;
}

const TRACKER_ITEM_TYPES: Record<Tracker['trackerType'], GeneralItemType> = {
   STATUS: 'STATUS_TRACKER',
   STORY_TAG: 'STORY_TAG_TRACKER',
   STORY_THEME: 'STORY_THEME_TRACKER',
};

const TRACKER_SLOTS: Record<Tracker['trackerType'], TrackerSlot> = {
   STATUS: 'statuses',
   STORY_TAG: 'storyTags',
   STORY_THEME: 'storyThemes',
};

const TRACKER_TINT_PREFIX: Record<Tracker['trackerType'], string> = {
   STATUS: 'card-type-status',
   STORY_TAG: 'card-type-storytag',
   STORY_THEME: 'card-type-storytheme',
};

const GAME_TINT_SUFFIX: Partial<Record<GameSystem, string>> = {
   LEGENDS: 'legends',
   CITY_OF_MIST: 'com',
   OTHERSCAPE: 'otherscape',
};

export function isLiveElementAddress(address: ElementAddress): address is LiveElementAddress {
   return address.kind === 'characterCard' || address.kind === 'characterTracker' || address.kind === 'characterJournal';
}

export function isLiveTracker(element: LiveElement): element is Tracker {
   return 'trackerType' in element;
}

export function isLiveJournal(element: LiveElement): element is Journal {
   return 'pages' in element;
}

/**
 * The element at `address` in the character, or null when it is not there. A tracker is looked up in its
 * own list only, so a story tag turned into a story theme no longer matches its old address. Returns the
 * record held by the character itself, so the result is stable across reads of the same state.
 */
export function findLiveElement(character: Character | null, address: LiveElementAddress): LiveElement | null {
   if (!character || character.id !== address.characterId) return null;
   switch (address.kind) {
      case 'characterCard':
         return character.cards.find((card) => card.id === address.cardId) ?? null;
      case 'characterTracker':
         return character.trackers[address.slot].find((tracker) => tracker.id === address.trackerId) ?? null;
      case 'characterJournal':
         return character.journals.find((journal) => journal.id === address.journalId) ?? null;
   }
}

/** The drawer item type the element would save as: its card type, its tracker kind, or a journal. */
export function liveElementItemType(element: LiveElement): GeneralItemType {
   if (isLiveJournal(element)) return 'JOURNAL';
   if (isLiveTracker(element)) return TRACKER_ITEM_TYPES[element.trackerType];
   return element.cardType;
}

/** The element's display name, as the sheet titles it. */
export function liveElementName(element: LiveElement, t: TFunction): string {
   if (isLiveJournal(element)) return deriveJournalTitle(element, t);
   if (!isLiveTracker(element)) return deriveCardTitle(element, t);
   const name = plainText(element.name);
   if (element.trackerType === 'STORY_THEME') return plainText(element.mainTag?.name).trim() || name.trim() || `[${t('Common.noName')}]`;
   if (name.trim()) return name;
   return `[${t(element.trackerType === 'STATUS' ? 'Trackers.statusNoName' : 'Trackers.storyTagNoName')}]`;
}

/** The card-type class a tracker takes on a sheet of `game`; undefined for a game without tracker palettes. */
export function trackerHeaderTintClass(trackerType: Tracker['trackerType'], game: GameSystem | undefined): string | undefined {
   const suffix = game ? GAME_TINT_SUFFIX[game] : undefined;
   return suffix ? `${TRACKER_TINT_PREFIX[trackerType]}-${suffix}` : undefined;
}

/** Every card and journal in sheet order, then statuses, story tags and story themes. */
export function liveElementTargets(character: Character): LiveElementTarget[] {
   const characterId = character.id;
   const sheet = resolveSheetItems(character).map((entry): LiveElementTarget => (
      entry.kind === 'card'
         ? { address: { kind: 'characterCard', characterId, cardId: entry.card.id }, element: entry.card }
         : { address: { kind: 'characterJournal', characterId, journalId: entry.journal.id }, element: entry.journal }
   ));
   const trackers = [...character.trackers.statuses, ...character.trackers.storyTags, ...character.trackers.storyThemes].map(
      (tracker): LiveElementTarget => ({
         address: { kind: 'characterTracker', characterId, slot: TRACKER_SLOTS[tracker.trackerType], trackerId: tracker.id },
         element: tracker,
      }),
   );
   return [...sheet, ...trackers];
}
