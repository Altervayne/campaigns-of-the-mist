/*
 * The Character sheet and character creation palette groups.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Type, Undo2, FilePlus, ListPlus, Skull, NotebookText, ZoomIn, ZoomOut, RotateCcw, Image as ImageIcon } from 'lucide-react';

// -- Utils Imports --
import { DEFAULT_SHEET_ZOOM, stepSheetZoom } from '@/lib/character/sheetZoom';
import { hasChallengeVariant } from '@/lib/utils/character';

// -- Store and Hook Imports --
import { useCharacterActions } from '@/lib/stores/characterStore';
import { getActiveSheetZoom, useTabManagerActions } from '@/lib/character/tabManagerStore';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';
import type { Character } from '@/lib/types/character';

interface CharacterCommandArgs {
   character: Character | null;
   activeTabId: string | null;
   onCreateChallenge: () => void;
   onCreateJournal: () => void;
}

export function useCharacterCommands({ character, activeTabId, onCreateChallenge, onCreateJournal }: CharacterCommandArgs): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { resetCharacter, addPortrait } = useCharacterActions();
   const { setTabZoom } = useTabManagerActions();

   // Creation commands need a game with cards/trackers; NEUTRAL has none.
   const currentGame = character?.game;
   const showCreationCommands = currentGame && currentGame !== 'NEUTRAL';
   // A challenge adopts the character's game, so its create command only shows for a game with a challenge variant.
   const showCreateChallenge = !!currentGame && hasChallengeVariant(currentGame);
   // The portrait is a sheet singleton, so its create command hides once one exists (like the add menu's row).
   const showCreatePortrait = !!character && !character.cards.some((c) => c.cardType === 'IMAGE_CARD');

   return [
      // #################################
      // ###   CHARACTER SHEET GROUP   ###
      // #################################
      { id: 'renameCharacter', scope: 'character', label: t('CommandPalette.commands.renameCharacter'), keywords: ['rename', 'character', 'name'], icon: Type, group: t('Common.characterSheet'), pageId: 'renameCharacter' },
      { id: 'resetCharacter', scope: 'character', label: t('CommandPalette.commands.resetCharacter'), keywords: ['reset', 'character', 'clear'], icon: Undo2, group: t('Common.characterSheet'), action: resetCharacter },
      // Sheet zoom (desktop content scale, per tab). Reset is the anchor; in/out step the nice levels.
      { id: 'resetSheetZoom', scope: 'character', label: t('CommandPalette.commands.resetSheetZoom'), keywords: ['zoom', 'reset', 'scale', 'size', '100', 'sheet'], icon: RotateCcw, group: t('Common.characterSheet'), action: () => activeTabId && setTabZoom(activeTabId, DEFAULT_SHEET_ZOOM) },
      { id: 'zoomInSheet', scope: 'character', label: t('CommandPalette.commands.zoomInSheet'), keywords: ['zoom', 'in', 'scale', 'bigger', 'larger', 'sheet'], icon: ZoomIn, group: t('Common.characterSheet'), action: () => activeTabId && setTabZoom(activeTabId, stepSheetZoom(getActiveSheetZoom(), 1)) },
      { id: 'zoomOutSheet', scope: 'character', label: t('CommandPalette.commands.zoomOutSheet'), keywords: ['zoom', 'out', 'scale', 'smaller', 'sheet'], icon: ZoomOut, group: t('Common.characterSheet'), action: () => activeTabId && setTabZoom(activeTabId, stepSheetZoom(getActiveSheetZoom(), -1)) },

      // ##########################
      // ###   CREATION GROUP   ###
      // ##########################
      ...(showCreationCommands ? [
         { id: 'createCard', scope: 'character' as const, label: t('CommandPalette.commands.createCard'), keywords: ['create', 'new', 'card'], icon: FilePlus, group: t('CommandPalette.groups.creation'), pageId: 'createCard_Type' },
         { id: 'createTracker', scope: 'character' as const, label: t('CommandPalette.commands.createTracker'), keywords: ['create', 'new', 'tracker', 'status', 'tag'], icon: ListPlus, group: t('CommandPalette.groups.creation'), pageId: 'createTracker_Type' },
      ] : []),
      // A challenge adopts the character's game; the command hides on a game with no challenge variant (NEUTRAL).
      ...(showCreateChallenge ? [
         { id: 'createChallenge', scope: 'character' as const, label: t('CommandPalette.commands.createChallengeCard'), keywords: ['challenge', 'threat', 'adversary', 'card', 'create', 'new'], icon: Skull, group: t('CommandPalette.groups.creation'), action: onCreateChallenge },
      ] : []),
      // A journal is game-agnostic (the character's own notebook), so it's creatable on any character tab too.
      { id: 'createJournal', scope: 'character', label: t('CommandPalette.commands.createJournal'), keywords: ['journal', 'notebook', 'notes', 'pages', 'create', 'new'], icon: NotebookText, group: t('CommandPalette.groups.creation'), action: onCreateJournal },
      // The portrait is a game-agnostic singleton; the command drops away once the sheet has one.
      ...(showCreatePortrait ? [
         { id: 'createPortrait', scope: 'character' as const, label: t('CommandPalette.commands.createPortrait'), keywords: ['portrait', 'image', 'picture', 'photo', 'avatar', 'create', 'new'], icon: ImageIcon, group: t('CommandPalette.groups.creation'), action: addPortrait },
      ] : []),
   ];
}
