/*
 * The Tabs palette group: new tabs are always offered; close and the neighbour switches follow the tab state.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { UserPlus, LayoutGrid, X, ChevronRight, ChevronLeft, NotebookPen, Map as MapIcon } from 'lucide-react';

// -- Store and Hook Imports --
import { useTabManagerActions } from '@/lib/character/tabManagerStore';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';

interface TabCommandArgs {
   openTabs: readonly { id: string }[];
   activeTabId: string | null;
}

export function useTabCommands({ openTabs, activeTabId }: TabCommandArgs): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { createBoardTab, createNoteTab, createMapTab, closeActiveTab, setActiveTab } = useTabManagerActions();

   // Neighbour tabs of the active one, wrapping at the ends. Only used when a tab is active
   // and there's more than one, so the index is always valid.
   const activeIndex = openTabs.findIndex((tab) => tab.id === activeTabId);
   const nextTabId = openTabs.length > 0 ? openTabs[(activeIndex + 1) % openTabs.length]?.id : undefined;
   const prevTabId = openTabs.length > 0 ? openTabs[(activeIndex - 1 + openTabs.length) % openTabs.length]?.id : undefined;
   const hasActiveTab = activeTabId !== null;

   return [
      // New character/board are always available; close/next/prev only when the tab state warrants.
      { id: 'newCharacter', scope: 'global', label: t('CommandPalette.commands.newCharacter'), keywords: ['tab', 'new', 'character', 'sheet'], icon: UserPlus, group: t('CommandPalette.groups.tabs'), pageId: 'newCharacter_Game' },
      { id: 'newBoard', scope: 'global', label: t('CommandPalette.commands.newBoard'), keywords: ['tab', 'new', 'board'], icon: LayoutGrid, group: t('CommandPalette.groups.tabs'), action: () => { void createBoardTab(); } },
      { id: 'newNote', scope: 'global', label: t('CommandPalette.commands.newNote'), keywords: ['tab', 'new', 'note', 'document', 'handout'], icon: NotebookPen, group: t('CommandPalette.groups.tabs'), action: () => { void createNoteTab(); } },
      { id: 'newMap', scope: 'global', label: t('CommandPalette.commands.newMap'), keywords: ['tab', 'new', 'map', 'territory', 'battlemap', 'image'], icon: MapIcon, group: t('CommandPalette.groups.tabs'), action: () => { void createMapTab(); } },
      ...(hasActiveTab ? [
         { id: 'closeTab', scope: 'global' as const, label: t('CommandPalette.commands.closeTab'), keywords: ['tab', 'close'], icon: X, group: t('CommandPalette.groups.tabs'), action: closeActiveTab },
      ] : []),
      ...(hasActiveTab && openTabs.length > 1 ? [
         { id: 'nextTab', scope: 'global' as const, label: t('CommandPalette.commands.nextTab'), keywords: ['tab', 'next', 'switch'], icon: ChevronRight, group: t('CommandPalette.groups.tabs'), action: () => nextTabId && setActiveTab(nextTabId) },
         { id: 'prevTab', scope: 'global' as const, label: t('CommandPalette.commands.prevTab'), keywords: ['tab', 'previous', 'switch'], icon: ChevronLeft, group: t('CommandPalette.groups.tabs'), action: () => prevTabId && setActiveTab(prevTabId) },
      ] : []),
   ];
}
