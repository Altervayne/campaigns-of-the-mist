/*
 * The Dice palette group.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Dices } from 'lucide-react';

// -- Store and Hook Imports --
import { useAppSettingsActions } from '@/lib/stores/appSettingsStore';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';

export function useDiceCommands(): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { toggleDiceTray } = useAppSettingsActions();

   return [
      // Both dice commands share a group so the search score ranks them (Roll leads "roll"; the tray toggle
      // leads "dice"/"die") - cmdk sorts within a group, not across, so they must sit together.
      { id: 'toggleDiceTray', scope: 'global', label: t('CommandPalette.commands.toggleDiceTray'), keywords: ['dice', 'die', 'tray', 'roll'], icon: Dices, group: t('CommandPalette.groups.dice'), action: toggleDiceTray },
      // Type a formula on the next page; the app tray applies it, opens, and rolls it.
      { id: 'rollDice', scope: 'global', label: t('CommandPalette.commands.rollDice'), keywords: ['roll', 'd20', 'd6', 'dice', 'die', 'tray'], icon: Dices, group: t('CommandPalette.groups.dice'), pageId: 'rollDice' },
   ];
}
