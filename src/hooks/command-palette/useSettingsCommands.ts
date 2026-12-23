/*
 * The Settings palette group: theme mode and palette, the settings libraries, and the card view.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';
import { useThemeMode } from '@/hooks/useThemeMode';
import { useOpenSettingsSection } from '@/hooks/command-palette/useOpenSettingsSection';

// -- Icon Imports --
import { BookOpen, FlipHorizontal, Sun, Moon, Palette, SwatchBook, Layers, Shapes, Tag, Tags } from 'lucide-react';

// -- Store and Hook Imports --
import { useAppSettingsActions } from '@/lib/stores/appSettingsStore';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';

export function useSettingsCommands(): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { setSideBySideView } = useAppSettingsActions();
   const openSettingsSection = useOpenSettingsSection();
   const { setMode } = useThemeMode();

   return [
      { id: 'setThemeModeLight', scope: 'global', label: t('CommandPalette.commands.setThemeModeLight'), keywords: ['light', 'mode', 'theme'], icon: Sun, group: t('CommandPalette.groups.settings'), action: () => setMode('light') },
      { id: 'setThemeModeDark', scope: 'global', label: t('CommandPalette.commands.setThemeModeDark'), keywords: ['dark', 'mode', 'theme'], icon: Moon, group: t('CommandPalette.groups.settings'), action: () => setMode('dark') },
      { id: 'setThemePalette', scope: 'global', label: t('CommandPalette.commands.setThemePalette'), keywords: ['palette', 'theme', 'color'], icon: Palette, group: t('CommandPalette.groups.settings'), pageId: 'setThemePalette' },
      { id: 'manageThemes', scope: 'global', label: t('CommandPalette.commands.manageThemes'), keywords: ['theme', 'themes', 'editor', 'manage', 'custom', 'palette'], icon: SwatchBook, group: t('CommandPalette.groups.settings'), action: () => openSettingsSection('appearance') },
      { id: 'openCardPalettes', scope: 'global', label: t('CommandPalette.commands.openCardPalettes'), keywords: ['card', 'palette', 'palettes', 'game', 'color', 'theme'], icon: Layers, group: t('CommandPalette.groups.settings'), action: () => openSettingsSection('cardPalettes') },
      { id: 'openStencilLibrary', scope: 'global', label: t('CommandPalette.commands.openStencilLibrary'), keywords: ['stencil', 'mask', 'shape', 'image', 'cutout'], icon: Shapes, group: t('CommandPalette.groups.settings'), action: () => openSettingsSection('stencils') },
      { id: 'openTagLibrary', scope: 'global', label: t('CommandPalette.commands.openTagLibrary'), keywords: ['tag', 'tags', 'label', 'category', 'organize', 'library'], icon: Tag, group: t('CommandPalette.groups.settings'), action: () => openSettingsSection('tags') },
      // Quick-create routes to the tag library (Settings -> Tags), where New is the first action; minting + opening
      // the editor from here would straddle the desktop dialog and mobile nav, so it stays a jump to the library.
      { id: 'createTag', scope: 'global', label: t('CommandPalette.commands.createTag'), keywords: ['tag', 'create', 'new', 'label', 'add'], icon: Tags, group: t('CommandPalette.groups.settings'), action: () => openSettingsSection('tags') },
      { id: 'viewFlipping', scope: 'character', label: t('CommandPalette.commands.viewFlipping'), keywords: ['flip', 'view', 'card'], icon: FlipHorizontal, group: t('CommandPalette.groups.settings'), action: () => setSideBySideView(false) },
      { id: 'viewSideBySide', scope: 'character', label: t('CommandPalette.commands.viewSideBySide'), keywords: ['side', 'view', 'card'], icon: BookOpen, group: t('CommandPalette.groups.settings'), action: () => setSideBySideView(true) },
   ];
}
