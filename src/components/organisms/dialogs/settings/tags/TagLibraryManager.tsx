// -- React Imports --
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Library Imports --
import toast from 'react-hot-toast';
import { DndContext, closestCenter } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Icon Imports --
import { Download, Plus, Upload } from 'lucide-react';

// -- DnD Component Imports --
import { Sortable, DragStaticWrapper } from '@/components/dnd';

// -- Component Imports --
import { TagRow } from './TagRow';
import { DeletedTagsSection } from './DeletedTagsSection';
import { MergeTagDialog } from './MergeTagDialog';

// -- Utils Imports --
import { DRAG_TYPES } from '@/lib/constants/dragDrop';
import { restrictToParentElement, restrictToVerticalAxis } from '@/lib/utils/dndModifiers';
import { exportTag, exportTagLibrary, importFromFile } from '@/lib/utils/export-import';
import { importErrorKey } from '@/lib/utils/importCompatibility';
import { ACCEPT_TAG_IMPORT } from '@/lib/utils/fileAccept';

// -- Store / Hook Imports --
import { useDesktopDragSensors } from '@/hooks/useDesktopDragSensors';
import { useActiveTags } from '@/hooks/tags/useActiveTags';
import { useDeletedTags } from '@/hooks/tags/useDeletedTags';
import { useTagActions } from '@/lib/stores/tagsStore';
import { useTagImport } from '@/hooks/tags/useTagImport';
import { useTagLibraryImport } from '@/hooks/tags/useTagLibraryImport';

// -- Type Imports --
import type { DragEndEvent } from '@dnd-kit/core';
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * The tag library manager: the active tags as a drag-reorderable list, an empty-state "create your first" action,
 * plus a collapsible restore section for soft-deleted tags. New tags are created then opened in the editor; a tag
 * duplicates its whole definition (never membership); export/import carry the definition only. A LOCAL DndContext
 * scopes reorder to this list, never the app-wide DnD. All chrome stays on theme tokens.
 */
export function TagLibraryManager({ onEdit }: { onEdit: (id: string) => void }) {
   const { t } = useTranslation();
   const tags = useActiveTags();
   const deletedTags = useDeletedTags();
   const { create, softDelete, restore, purge, reorder } = useTagActions();

   const importInputRef = useRef<HTMLInputElement>(null);
   const importFormRef = useRef<HTMLFormElement>(null);
   const importTag = useTagImport();

   // The whole-library import rides its own hidden input so it stays separate from the per-tag import.
   const libraryImportInputRef = useRef<HTMLInputElement>(null);
   const libraryImportFormRef = useRef<HTMLFormElement>(null);
   const importTagLibrary = useTagLibraryImport();

   // The tag a merge was invoked on (the loser); drives the merge dialog.
   const [mergeSource, setMergeSource] = useState<TagRecord | null>(null);

   // The row to reveal + flash after an import, so a new entry is never lost below the fold.
   const [highlightId, setHighlightId] = useState<string | null>(null);
   useEffect(() => {
      if (!highlightId) return;
      const timer = window.setTimeout(() => setHighlightId(null), 1600);
      return () => window.clearTimeout(timer);
   }, [highlightId]);

   // A LOCAL drag context, scoped to this list. The small activation distance lets a grip tap fire without a drag.
   const sensors = useDesktopDragSensors();
   const handleDragEnd = (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const from = tags.findIndex((tag) => tag.id === active.id);
      const to = tags.findIndex((tag) => tag.id === over.id);
      if (from < 0 || to < 0) return;
      void reorder(from, to);
   };

   // Create a blank tag with sensible defaults, then drop straight into the editor on it.
   const createNew = async () => {
      const record = await create({ name: t('SettingsDialog.tags.newTagName'), icon: 'tag' });
      onEdit(record.id);
   };

   // Duplicate a tag's whole definition (never its membership) into a fresh appended entry.
   const duplicate = (tag: TagRecord) => {
      void create({
         name: t('SettingsDialog.tags.copyName', { name: tag.name }),
         icon: tag.icon,
         imageAssetHash: tag.imageAssetHash,
         description: tag.description,
         color: tag.color,
         display: tag.display,
      }).then((record) => setHighlightId(record.id));
   };

   const exportOne = async (tag: TagRecord) => {
      try {
         await exportTag({ name: tag.name, icon: tag.icon, imageAssetHash: tag.imageAssetHash, description: tag.description, color: tag.color, display: tag.display });
         toast.success(t('Notifications.tag.exported'));
      } catch (error) {
         console.error('Tag export failed:', error);
         toast.error(t('Notifications.general.exportError'));
      }
   };

   const deleteOne = (tag: TagRecord) => {
      void softDelete(tag.id);
      toast.success(t('Notifications.tag.deleted'));
   };

   const handleImportSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
         const imported = await importFromFile(file);
         const newId = await importTag(imported);
         if (newId) setHighlightId(newId);
      } catch (error) {
         console.error('Tag import failed:', error);
         toast.error(t(importErrorKey(error)));
      }
      importFormRef.current?.reset();
   };

   const handleExportAll = async () => {
      try {
         await exportTagLibrary();
         toast.success(t('Notifications.tag.libraryExported'));
      } catch (error) {
         console.error('Tag library export failed:', error);
         toast.error(t('Notifications.general.exportError'));
      }
   };

   const handleLibraryImportSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
         const imported = await importFromFile(file);
         await importTagLibrary(imported);
      } catch (error) {
         console.error('Tag library import failed:', error);
         toast.error(t(importErrorKey(error)));
      }
      libraryImportFormRef.current?.reset();
   };

   return (
      <div className="flex flex-col gap-3">
         {/* Toolbar: New + whole-library export/import + per-tag import (import icon-only, its label in the tooltip). */}
         <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button variant="outline" size="sm" onClick={createNew} className="cursor-pointer">
               <Plus className="mr-1 h-4 w-4" />{t('SettingsDialog.tags.newTag')}
            </Button>
            <Button variant="ghost" size="sm" onClick={handleExportAll} className="cursor-pointer text-muted-foreground hover:text-foreground">
               <Upload className="mr-1 h-4 w-4" />{t('SettingsDialog.tags.exportAll')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => libraryImportInputRef.current?.click()} className="cursor-pointer text-muted-foreground hover:text-foreground">
               <Download className="mr-1 h-4 w-4" />{t('SettingsDialog.tags.importLibrary')}
            </Button>
            <Tooltip>
               <TooltipTrigger asChild>
                  <Button
                     variant="ghost"
                     size="icon"
                     onClick={() => importInputRef.current?.click()}
                     aria-label={t('SettingsDialog.tags.import')}
                     title={t('SettingsDialog.tags.import')}
                     className="touch-target h-8 w-8 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                     <Download className="h-4 w-4" />
                  </Button>
               </TooltipTrigger>
               <TooltipContent>{t('SettingsDialog.tags.import')}</TooltipContent>
            </Tooltip>
         </div>

         {tags.length === 0 ? (
            // Empty state: a friendly hint plus the create affordance.
            <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-border px-6 py-10 text-center">
               <p className="text-sm text-muted-foreground">{t('SettingsDialog.tags.empty')}</p>
               <Button variant="outline" size="sm" onClick={createNew} className="cursor-pointer">
                  <Plus className="mr-1 h-4 w-4" />{t('SettingsDialog.tags.createFirst')}
               </Button>
            </div>
         ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis, restrictToParentElement]} onDragEnd={handleDragEnd}>
               <SortableContext items={tags.map((tag) => tag.id)} strategy={verticalListSortingStrategy}>
                  <div className="flex flex-col gap-1">
                     {tags.map((tag) => (
                        <Sortable key={tag.id} id={tag.id} data={{ type: DRAG_TYPES.TAG, item: tag }}>
                           {({ dragAttributes, dragListeners, isBeingDragged }) => (
                              <DragStaticWrapper isBeingDragged={isBeingDragged}>
                                 <div className={highlightId === tag.id ? 'rounded-md ring-2 ring-primary' : undefined}>
                                    <TagRow
                                       tag={tag}
                                       dragHandle={{ dragAttributes, dragListeners }}
                                       onEdit={onEdit}
                                       onDuplicate={duplicate}
                                       onExport={exportOne}
                                       onMerge={setMergeSource}
                                       onDelete={deleteOne}
                                    />
                                 </div>
                              </DragStaticWrapper>
                           )}
                        </Sortable>
                     ))}
                  </div>
               </SortableContext>
            </DndContext>
         )}

         <DeletedTagsSection deletedTags={deletedTags} onRestore={(id) => void restore(id)} onPurge={(id) => void purge(id)} />

         {mergeSource && <MergeTagDialog key={mergeSource.id} loser={mergeSource} tags={tags} onClose={() => setMergeSource(null)} />}

         <form ref={importFormRef} className="hidden">
            <input type="file" ref={importInputRef} onChange={handleImportSelected} accept={ACCEPT_TAG_IMPORT} />
         </form>
         <form ref={libraryImportFormRef} className="hidden">
            <input type="file" ref={libraryImportInputRef} onChange={handleLibraryImportSelected} accept={ACCEPT_TAG_IMPORT} />
         </form>
      </div>
   );
}
