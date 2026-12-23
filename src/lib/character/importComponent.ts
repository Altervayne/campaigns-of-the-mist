// -- Utils Imports --
import { harmonizeData } from '@/lib/harmonization';
import { isUsableCard, isUsableTracker } from './componentShape';

// -- Type Imports --
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { GeneralItemType } from '@/lib/types/common';
import type { ExportFile } from '@/lib/utils/export-import';

/*
 * The one import of a card or tracker file onto a character sheet. Every surface that takes such a file goes
 * through it, so they all accept, refuse, and report the same way.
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

/**
 * Adds the card or tracker in `file` to the character of `store`. A refused file changes nothing. A card is
 * held to the character's game by its own details, which pick its renderer, never by the envelope around it.
 * A tracker has no game, whatever its file says.
 */
export function importComponent(file: ExportFile, store: CharacterStore | null): ComponentImportOutcome {
   if (!COMPONENT_TYPES.some((type) => type === file.fileType)) return refused('Notifications.general.importFailed');

   const { character, actions } = store?.getState() ?? {};
   if (!character || !actions) return refused('Notifications.general.importFailedNoCharacter');

   const component = readContent(file);
   if (isUsableTracker(component)) {
      actions.addImportedTracker(component);
      return IMPORTED;
   }
   if (!isUsableCard(component)) return refused('Notifications.general.importFailed');

   const { game } = component.details;
   if (game !== 'NEUTRAL' && game !== character.game) {
      return refused(component.cardType === 'CHALLENGE_CARD'
         ? 'Notifications.general.importFailedWrongGameChallenge'
         : 'Notifications.general.importFailedWrongGame');
   }
   return actions.addImportedCard(component) ? IMPORTED : refused('Notifications.character.duplicatePortrait');
}
