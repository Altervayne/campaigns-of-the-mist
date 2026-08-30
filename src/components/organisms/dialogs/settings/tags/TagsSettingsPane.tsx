// -- React Imports --
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';

// -- Icon Imports --
import { ChevronLeft } from 'lucide-react';

// -- Component Imports --
import { TagLibraryManager } from './TagLibraryManager';
import { TagEditor } from './TagEditor';
import { useSettingsFocus } from '../settingsFocus';

// -- Store / Hook Imports --
import { useActiveTags } from '@/hooks/tags/useActiveTags';
import { useTagActions } from '@/lib/stores/tagsStore';

/*
 * The Tags section: a reusable library of tags applied elsewhere (the drawer, maps) later. This slice is pure
 * authoring - create / edit / reorder / soft-delete + restore / import-export. The pane frames the manager, and
 * takes the whole hub over for the per-tag editor (the theme / card-palette editor pattern). Edits commit
 * immediately, so there is no unsaved-draft guard; leaving the section just collapses the takeover.
 */
export function TagsSettingsPane() {
   const { t } = useTranslation();
   const { editorOpen, setEditorOpen } = useSettingsFocus();

   const tags = useActiveTags();
   const { update } = useTagActions();

   const [editingId, setEditingId] = useState<string | null>(null);
   const editingTag = tags.find((tag) => tag.id === editingId);

   // Leaving the section collapses the takeover, so a reopen always lands on the list.
   useEffect(() => () => setEditorOpen(false), [setEditorOpen]);

   // A tag deleted (or purged) while its editor is open collapses the takeover back to the list.
   useEffect(() => {
      if (editorOpen && editingId && !tags.some((tag) => tag.id === editingId)) setEditorOpen(false);
   }, [editorOpen, editingId, tags, setEditorOpen]);

   const openEditor = (id: string) => { setEditingId(id); setEditorOpen(true); };
   const closeEditor = () => setEditorOpen(false);

   // The takeover shows only with a live tag to edit; a tag deleted mid-edit drops back to the list.
   if (editorOpen && editingTag) {
      return (
         <div className="flex h-full min-h-0 flex-col bg-background">
            <TagEditor
               key={editingTag.id}
               tag={editingTag}
               onChange={(changes) => update(editingTag.id, changes)}
               headerLeft={
                  <Button variant="ghost" size="sm" onClick={closeEditor} className="shrink-0 cursor-pointer">
                     <ChevronLeft className="h-4 w-4" />{t('SettingsShell.sections.tags')}
                  </Button>
               }
            />
         </div>
      );
   }

   return (
      <div className="flex h-full flex-col gap-4">
         <p className="shrink-0 text-sm text-muted-foreground">{t('SettingsDialog.tags.description')}</p>
         <TagLibraryManager onEdit={openEditor} />
      </div>
   );
}
