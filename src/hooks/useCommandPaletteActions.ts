/*
 * The command palette's list: composes the per-domain command hooks and keeps the entries that apply to the
 * active workspace.
 */

// -- React Imports --
import React from 'react';

// -- Hook Imports --
import { useElementWindowCommands } from '@/hooks/command-palette/useElementWindowCommands';
import { useGeneralCommands } from '@/hooks/command-palette/useGeneralCommands';
import { useTabCommands } from '@/hooks/command-palette/useTabCommands';
import { useDiceCommands } from '@/hooks/command-palette/useDiceCommands';
import { useSettingsCommands } from '@/hooks/command-palette/useSettingsCommands';
import { useExportCommands } from '@/hooks/command-palette/useExportCommands';
import { useFindInDrawerCommands } from '@/hooks/command-palette/useFindInDrawerCommands';
import { useNoteCommands } from '@/hooks/command-palette/useNoteCommands';
import { useCharacterCommands } from '@/hooks/command-palette/useCharacterCommands';
import { useBoardCommands } from '@/hooks/command-palette/useBoardCommands';

// -- Local Imports --
import { FEATURE_UI } from '@features/ui';

// -- Store and Hook Imports --
import { useCharacterStore } from '@/lib/stores/characterStore';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { useSaveToDrawer } from '@/hooks/useSaveToDrawer';

// -- Type Imports --
import type { FeatureCommands } from '@/features/ui/featureUi';
import type { TabType } from '@/lib/workspaceKind/tabTypes';



interface CommandActionArgs {
   onToggleEditMode: () => void;
   onToggleDrawer: () => void;
   onOpenSettings: () => void;
   onImportFile: () => void;
   onExportNoteMarkdown: () => void;
   onCreateChallenge: () => void;
   onCreateJournal: () => void;
}

export interface CommandAction {
   id: string;
   label: string;
   icon: React.ElementType;
   group: string;
   /** Hidden alias tokens cmdk matches on alongside the label (English, not user-facing). */
   keywords?: string[];
   action?: () => void;
   pageId?: string;
}

/** The workspace a command applies to. `global` shows everywhere; the rest only on that tab kind. */
export type CommandScope = 'global' | TabType;

export type ScopedCommand = CommandAction & { scope: CommandScope };

export function useCommandPaletteActions({ onToggleEditMode, onToggleDrawer, onOpenSettings, onImportFile, onExportNoteMarkdown, onCreateChallenge, onCreateJournal }: CommandActionArgs): CommandAction[] {
   const character = useCharacterStore((state) => state.character);
   const saves = useSaveToDrawer();

   const openTabs = useTabManagerStore((state) => state.openTabs);
   const activeTabId = useTabManagerStore((state) => state.activeTabId);

   // The active workspace is the active tab's kind (null active = the menu). A tab-scoped command shows
   // only on its own kind; the menu gets the global set.
   const activeWorkspace = openTabs.find((tab) => tab.id === activeTabId)?.type ?? 'menu';

   // The list is fixed per build, so these hooks run in a constant order.
   const featureCommands = FEATURE_UI.map((feature) => feature.useCommands(saves));
   const fromFeatures = (place: keyof FeatureCommands) => featureCommands.flatMap((commands) => commands[place] ?? []);
   const generalCommands = useGeneralCommands({ onToggleEditMode, onToggleDrawer, onOpenSettings, onImportFile, featureImports: fromFeatures('import') });
   const tabCommands = useTabCommands({ openTabs, activeTabId, featureTabs: fromFeatures('newTab') });
   const elementWindowCommands = useElementWindowCommands();
   const diceCommands = useDiceCommands();
   const settingsCommands = useSettingsCommands();
   const exportCommands = useExportCommands({
      character,
      onExportNoteMarkdown,
      saveCharacterToDrawer: saves.saveCharacterToDrawer,
      saveBoardToDrawer: saves.saveBoardToDrawer,
      featureExports: fromFeatures('export'),
   });
   const findInDrawerCommands = useFindInDrawerCommands(character, fromFeatures('findInDrawer'));
   const noteCommands = useNoteCommands();
   const characterCommands = useCharacterCommands({ character, activeTabId, onCreateChallenge, onCreateJournal });
   const boardCommands = useBoardCommands();

   // Labels are clean i18n text; cmdk narrows on `keywords` (English alias tokens) too.
   // The spread order is the list order, which decides how cmdk ranks ties.
   const allCommands: ScopedCommand[] = [
      ...generalCommands,
      ...tabCommands,
      ...elementWindowCommands,
      ...diceCommands,
      ...settingsCommands,
      ...exportCommands,
      ...findInDrawerCommands,
      ...noteCommands,
      ...fromFeatures('own'),
      ...characterCommands,
      ...boardCommands,
   ];

   // Each tab kind gets the global commands plus its own scope; the menu gets globals only.
   return allCommands.filter((command) => command.scope === 'global' || command.scope === activeWorkspace);
};
