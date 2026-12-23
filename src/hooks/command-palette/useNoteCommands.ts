/*
 * The Note palette group.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ListTree, Link } from 'lucide-react';

// -- Store and Hook Imports --
import { useAppSettingsActions } from '@/lib/stores/appSettingsStore';
import { useActiveNoteInstance } from '@/lib/notes/ActiveNoteStoreContext';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';

export function useNoteCommands(): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { toggleNoteOutline } = useAppSettingsActions();
   const activeNote = useActiveNoteInstance();

   return [
      { id: 'toggleNoteOutline', scope: 'note', label: t('CommandPalette.commands.toggleNoteOutline'), keywords: ['outline', 'toc', 'contents', 'headings', 'sections', 'sidebar', 'note'], icon: ListTree, group: t('CommandPalette.groups.note'), action: toggleNoteOutline },
      { id: 'jumpToSection', scope: 'note', label: t('CommandPalette.commands.jumpToSection'), keywords: ['jump', 'goto', 'section', 'heading', 'outline', 'navigate', 'note'], icon: ListTree, group: t('CommandPalette.groups.note'), pageId: 'jumpToSection' },
      // Opens the toolbar's search-first link picker at the caret (flips to Live first). Note-scoped.
      { id: 'insertLink', scope: 'note', label: t('CommandPalette.commands.insertLink'), keywords: ['link', 'insert', 'url', 'portal', 'anchor', 'reference', 'section', 'note'], icon: Link, group: t('CommandPalette.groups.note'), action: () => activeNote?.getState().actions.openLinkPicker() },
   ];
}
