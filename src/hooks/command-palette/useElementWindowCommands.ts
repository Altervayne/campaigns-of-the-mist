// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { AppWindow, Crosshair, PictureInPicture2, X } from 'lucide-react';

// -- Store Imports --
import { useAppGeneralStateActions } from '@/lib/stores/appGeneralStateStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

// -- Hook Imports --
import { useBoardSelectionHasWindow } from '@/hooks/elementWindow/useBoardSelectionHasWindow';
import { useCanHostElementWindows } from '@/hooks/elementWindow/useCanHostElementWindows';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';

/*
 * The Windows palette group. Opening is offered wherever windows can host and no tutorial runs, Pop out card
 * on a character tab, and Open selection on a board tab with one window-capable item selected. Focus needs a
 * window to choose between (two or more), Close all needs at least one. Below the hosting gate the host draws
 * nothing, so none of them is offered.
 */
export function useElementWindowCommands(): ScopedCommand[] {
   const { t } = useTranslation();
   const canHost = useCanHostElementWindows();
   const tutorialIdle = useTutorialStore((state) => state.activeTutorialId === null);
   const windowCount = useElementWindowStore((state) => state.windows.length);
   const hasWindowSelection = useBoardSelectionHasWindow();
   const { requestBoardAction } = useAppGeneralStateActions();
   if (!canHost) return [];

   const group = t('CommandPalette.groups.windows');
   const commands: ScopedCommand[] = [];
   if (tutorialIdle) {
      commands.push({ id: 'openElementWindow', scope: 'global', label: t('CommandPalette.commands.openElementWindow'), keywords: ['window', 'open', 'element', 'card', 'tracker', 'journal', 'table', 'challenge', 'float', 'pop'], icon: AppWindow, group, pageId: 'openElementWindow' });
      commands.push({ id: 'popOutCard', scope: 'character', label: t('CommandPalette.commands.popOutCard'), keywords: ['pop', 'out', 'window', 'card', 'tracker', 'journal', 'float', 'detach', 'sheet'], icon: PictureInPicture2, group, pageId: 'popOutCard' });
      if (hasWindowSelection) {
         commands.push({ id: 'openSelectionInWindow', scope: 'board', label: t('CommandPalette.commands.openSelectionInWindow'), keywords: ['window', 'open', 'selection', 'selected', 'card', 'tracker', 'journal', 'table', 'float', 'pop', 'board'], icon: PictureInPicture2, group, action: () => requestBoardAction('openSelectionInWindow') });
      }
   }
   if (windowCount >= 2) {
      commands.push({ id: 'focusElementWindow', scope: 'global', label: t('CommandPalette.commands.focusElementWindow'), keywords: ['window', 'focus', 'switch', 'front', 'raise', 'element'], icon: Crosshair, group, pageId: 'focusElementWindow' });
   }
   if (windowCount >= 1) {
      commands.push({ id: 'closeElementWindows', scope: 'global', label: t('CommandPalette.commands.closeElementWindows'), keywords: ['window', 'windows', 'close', 'all', 'dismiss', 'element'], icon: X, group, action: () => useElementWindowStore.getState().actions.closeAll() });
   }
   return commands;
}
