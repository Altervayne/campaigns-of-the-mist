// -- Utils Imports --
import { harmonizeData } from '@/lib/harmonization';
import { itemUnavailableReason } from '@/lib/drawer/unavailableReason';
import { isUsableCard, isUsableTracker } from './componentShape';

// -- Type Imports --
import type { CharacterState, CharacterStore } from '@/lib/stores/characterStore';
import type { Card, Character } from '@/lib/types/character';
import type { GameSystem, GeneralItemType } from '@/lib/types/common';
import type { DrawerItem } from '@/lib/types/drawer';
import type { ExportFile } from '@/lib/utils/export-import';

/*
 * The one way a card or tracker goes onto a character sheet, from a file or from inside the app. Every surface
 * that adds one goes through it, so they all accept, refuse, and report the same way.
 */

/** Every file type a sheet takes as a component. */
export const COMPONENT_TYPES = [
   'CHARACTER_CARD',
   'CHARACTER_THEME',
   'GROUP_THEME',
   'LOADOUT_THEME',
   'CHALLENGE_CARD',
   'IMAGE_CARD',
   'STATUS_TRACKER',
   'STORY_TAG_TRACKER',
   'STORY_THEME_TRACKER',
] as const satisfies readonly GeneralItemType[];

export function isComponentType(type: string): boolean {
   return COMPONENT_TYPES.some((componentType) => componentType === type);
}

/** How an import ended, as the toast to raise: its kind and its message key. */
export interface ComponentImportOutcome {
   kind: 'success' | 'error';
   messageKey: string;
}

const IMPORTED: ComponentImportOutcome = { kind: 'success', messageKey: 'Notifications.character.componentImported' };
const refused = (messageKey: string): ComponentImportOutcome => ({ kind: 'error', messageKey });

/** The harmonized content, or null when it is too damaged to walk. */
function readContent({ content, fileType }: ExportFile): unknown {
   try {
      return harmonizeData(content, fileType);
   } catch {
      return null;
   }
}

/** Whether a card may go on a sheet of `game`: its own details decide, and one naming no game is never the wrong one. */
function cardFitsGame(card: Card, game: GameSystem): boolean {
   const cardGame = card.details?.game ?? 'NEUTRAL';
   return cardGame === 'NEUTRAL' || cardGame === game;
}

/**
 * Whether a drawer item may go on a sheet of `game`, as {@link addComponent} will decide on the drop. Only a
 * card is held to its own game and a tracker has none; any other type goes by its wrapper.
 * A file kept as is fits none, nor does an item this build cannot open.
 */
export function drawerItemFitsGame({ type, content, game: wrapperGame }: DrawerItem, game: GameSystem): boolean {
   if (type === 'KEPT_FILE' || itemUnavailableReason(type)) return false;
   if (content && 'cardType' in content) return cardFitsGame(content, game);
   if (content && 'trackerType' in content) return true;
   return wrapperGame === 'NEUTRAL' || wrapperGame === game;
}

/** The character a component goes to, with the two actions that add one. */
interface ComponentTarget {
   character: Character | null | undefined;
   actions: Pick<CharacterState['actions'], 'addImportedCard' | 'addImportedTracker'>;
}

/**
 * Adds a card or tracker to a character. Refused content changes nothing. A card is held to the character's
 * game by its own details, which pick its renderer, never by the envelope or drawer item around it. A tracker
 * has no game, whatever its file says. `content` is expected harmonized, as everything the drawer and the
 * sheets hold already is.
 */
export function addComponent(content: unknown, { character, actions }: ComponentTarget): ComponentImportOutcome {
   if (!character) return refused('Notifications.general.importFailedNoCharacter');

   if (isUsableTracker(content)) {
      actions.addImportedTracker(content);
      return IMPORTED;
   }
   if (!isUsableCard(content)) return refused('Notifications.general.importFailed');

   if (!cardFitsGame(content, character.game)) {
      return refused(content.cardType === 'CHALLENGE_CARD'
         ? 'Notifications.general.importFailedWrongGameChallenge'
         : 'Notifications.general.importFailedWrongGame');
   }
   return actions.addImportedCard(content) ? IMPORTED : refused('Notifications.character.duplicatePortrait');
}

/** Adds the card or tracker in `file` to the character of `store`. */
export function importComponent(file: ExportFile, store: CharacterStore | null): ComponentImportOutcome {
   if (!isComponentType(file.fileType)) return refused('Notifications.general.importFailed');
   if (!store) return refused('Notifications.general.importFailedNoCharacter');
   return addComponent(readContent(file), store.getState());
}
