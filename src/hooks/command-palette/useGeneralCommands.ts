/*
 * The General palette group: the app-wide toggles, the settings hub doors, import, undo and redo.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';
import { useDeviceType } from '@/hooks/useDeviceType';
import { useOpenSettingsSection } from '@/hooks/command-palette/useOpenSettingsSection';

// -- Icon Imports --
import { FileText, Import, Pencil, Settings, Sparkles, Megaphone, Info, GraduationCap, PanelLeftOpen, Undo2, Redo2, Waypoints, Filter } from 'lucide-react';

// -- Store and Hook Imports --
import { useAppSettingsActions } from '@/lib/stores/appSettingsStore';
import { useAppGeneralStateActions } from '@/lib/stores/appGeneralStateStore';
import { undoActiveContext, redoActiveContext } from '@/lib/history/undoRouting';
import { getTutorialsForPlatform } from '@/lib/tutorial/definitions';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';

interface GeneralCommandArgs {
   onToggleEditMode: () => void;
   onToggleDrawer: () => void;
   onOpenSettings: () => void;
   onImportFile: () => void;
}

export function useGeneralCommands({ onToggleEditMode, onToggleDrawer, onOpenSettings, onImportFile }: GeneralCommandArgs): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { toggleNavigator } = useAppSettingsActions();
   const { requestDrawerImport, requestDrawerFilters } = useAppGeneralStateActions();
   const openSettingsSection = useOpenSettingsSection();
   const { deviceType } = useDeviceType();
   // The jump-to-a-tutorial picker only earns a slot when there's something to start (empty until the real
   // tutorials are authored; the `dev.` scenarios surface it in dev). openTutorials -> hub@learn stays regardless.
   const hasTutorials = getTutorialsForPlatform(deviceType).length > 0;

   return [
      { id: 'toggleEdit', scope: 'character', label: t('CommandPalette.commands.toggleEdit'), keywords: ['edit', 'toggle'], icon: Pencil, group: t('Common.general'), action: onToggleEditMode },
      { id: 'toggleDrawer', scope: 'global', label: t('CommandPalette.commands.toggleDrawer'), keywords: ['drawer', 'toggle'], icon: PanelLeftOpen, group: t('Common.general'), action: onToggleDrawer },
      // Opens the drawer and reveals its search Filters panel (whose tag facet is the filter target).
      { id: 'filterByTag', scope: 'global', label: t('CommandPalette.commands.filterByTag'), keywords: ['filter', 'tag', 'tags', 'drawer', 'search', 'facet'], icon: Filter, group: t('Common.general'), action: requestDrawerFilters },
      { id: 'toggleNavigator', scope: 'global', label: t('CommandPalette.commands.toggleNavigator'), keywords: ['navigator', 'portals', 'graph', 'links', 'crawl', 'jump', 'toggle', 'panel'], icon: Waypoints, group: t('Common.general'), action: toggleNavigator },
      { id: 'openSettings', scope: 'global', label: t('CommandPalette.commands.openSettings'), keywords: ['settings', 'preferences', 'config'], icon: Settings, group: t('Common.general'), action: onOpenSettings },
      { id: 'openWhatsNew', scope: 'global', label: t('CommandPalette.commands.openWhatsNew'), keywords: ['what', 'new', 'patch', 'notes', 'release', 'changelog', 'update'], icon: Sparkles, group: t('Common.general'), action: () => openSettingsSection('whatsNew') },
      { id: 'viewAnnouncements', scope: 'global', label: t('CommandPalette.commands.viewAnnouncements'), keywords: ['announcements', 'notices', 'news', 'messages', 'banner', 'alerts'], icon: Megaphone, group: t('Common.general'), action: () => openSettingsSection('announcements') },
      { id: 'openAbout', scope: 'global', label: t('CommandPalette.commands.openAbout'), keywords: ['about', 'info', 'license', 'credits', 'version'], icon: Info, group: t('Common.general'), action: () => openSettingsSection('about') },
      { id: 'openTutorials', scope: 'global', label: t('CommandPalette.commands.openTutorials'), keywords: ['tutorials', 'learn', 'help', 'onboarding', 'guide', 'teach'], icon: GraduationCap, group: t('Common.general'), action: () => openSettingsSection('learn') },
      ...(hasTutorials ? [
         { id: 'startTutorial', scope: 'global' as const, label: t('CommandPalette.commands.startTutorial'), keywords: ['tutorial', 'start', 'learn', 'lesson', 'teach', 'guide', 'run'], icon: GraduationCap, group: t('Common.general'), pageId: 'startTutorial' },
      ] : []),
      { id: 'importFile', scope: 'global', label: t('CommandPalette.commands.importFile'), keywords: ['import', 'file', 'load', 'open', '.cotm'], icon: Import, group: t('Common.general'), action: onImportFile },
      // Routes to the DRAWER's PDF-capable picker (via the store signal), not the sheet importer - only
      // the drawer import accepts `.pdf`. Signals through the store like the board actions, so it needs
      // no prop threading; the side-panel Drawer opens its file input in response.
      { id: 'importPdf', scope: 'global', label: t('CommandPalette.commands.importPdf'), keywords: ['import', 'pdf', 'rulebook', 'document', 'load'], icon: FileText, group: t('Common.general'), action: requestDrawerImport },
      // Undo/Redo route themselves (drawer / board / character), so they show in any workspace.
      { id: 'undo', scope: 'global', label: t('CommandPalette.commands.undo'), keywords: ['undo', 'revert', 'back'], icon: Undo2, group: t('Common.general'), action: undoActiveContext },
      { id: 'redo', scope: 'global', label: t('CommandPalette.commands.redo'), keywords: ['redo', 'forward'], icon: Redo2, group: t('Common.general'), action: redoActiveContext },
   ];
}
