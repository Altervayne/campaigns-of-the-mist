// -- React Imports --
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

// -- Icon Imports --
import { Copy, Download, Merge, MoreHorizontal, Pencil, Plus, Trash2, Upload } from 'lucide-react';

// -- Component Imports --
import { TagGlyph } from '@/components/molecules/tags/TagGlyph';
import { DeletedTagsSection } from '@/components/organisms/dialogs/settings/tags/DeletedTagsSection';
import { MergeTagDialog } from '@/components/organisms/dialogs/settings/tags/MergeTagDialog';

// -- Utils Imports --
import { exportTag, exportTagLibrary, importFromFile } from '@/lib/utils/export-import';
import { importErrorKey } from '@/lib/utils/importCompatibility';
import { ACCEPT_TAG_IMPORT } from '@/lib/utils/fileAccept';

// -- Store / Hook Imports --
import { useActiveTags } from '@/hooks/tags/useActiveTags';
import { useDeletedTags } from '@/hooks/tags/useDeletedTags';
import { useTagActions } from '@/lib/stores/tagsStore';
import { useTagImport } from '@/hooks/tags/useTagImport';
import { useTagLibraryImport } from '@/hooks/tags/useTagLibraryImport';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * The tag library list, built for touch: every active tag is a row opening the editor on tap, with an
 * always-visible row menu (edit / duplicate / export / merge / delete) since there is no hover. New creates a
 * blank tag and drops into the editor on it; Import pulls a .cotm tag file, re-linking by identity. Below sits
 * the shared restore section for soft-deleted tags. Reorder is intentionally omitted (the card-palette list sets
 * the precedent). All chrome stays on theme tokens.
 */
export function MobileTagList({ onOpenEditor }: { onOpenEditor: (id: string) => void }) {
   const { t } = useTranslation();
   const tags = useActiveTags();
   const deletedTags = useDeletedTags();
   const { create, softDelete, restore, purge } = useTagActions();
   const importTag = useTagImport();
   const importTagLibrary = useTagLibraryImport();

   const [mergeSource, setMergeSource] = useState<TagRecord | null>(null);

   const importInputRef = useRef<HTMLInputElement>(null);
   const importFormRef = useRef<HTMLFormElement>(null);
   const libraryImportInputRef = useRef<HTMLInputElement>(null);
   const libraryImportFormRef = useRef<HTMLFormElement>(null);

   // Create a blank tag with sensible defaults, then open the editor on it.
   const createNew = async () => {
      const record = await create({ name: t('SettingsDialog.tags.newTagName'), icon: 'tag' });
      onOpenEditor(record.id);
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
      });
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
         await importTag(imported);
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

   const renderRow = (tag: TagRecord) => (
      <div
         key={tag.id}
         onClick={() => onOpenEditor(tag.id)}
         className="flex min-h-14 cursor-pointer items-center gap-3 rounded-md border border-border px-3 hover:bg-muted"
      >
         <TagGlyph tag={tag} className="h-9 w-9 shrink-0" />
         <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-base font-medium">{tag.name}</span>
            {tag.description && <span className="truncate text-xs text-muted-foreground">{tag.description}</span>}
         </div>
         <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(event) => event.stopPropagation()}>
               <Button variant="ghost" size="icon" aria-label={t('SettingsDialog.tags.actionsMenu')} className="h-11 w-11 shrink-0 cursor-pointer">
                  <MoreHorizontal className="h-5 w-5" />
               </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent onClick={(event) => event.stopPropagation()}>
               <DropdownMenuItem onClick={() => onOpenEditor(tag.id)} className="cursor-pointer">
                  <Pencil className="mr-2 h-4 w-4" /><span>{t('Common.edit')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={() => duplicate(tag)} className="cursor-pointer">
                  <Copy className="mr-2 h-4 w-4" /><span>{t('SettingsDialog.tags.duplicate')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={() => void exportOne(tag)} className="cursor-pointer">
                  <Upload className="mr-2 h-4 w-4" /><span>{t('SettingsDialog.tags.export')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={() => setMergeSource(tag)} className="cursor-pointer">
                  <Merge className="mr-2 h-4 w-4" /><span>{t('SettingsDialog.tags.merge')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={() => deleteOne(tag)} variant="destructive" className="cursor-pointer">
                  <Trash2 className="mr-2 h-4 w-4" /><span>{t('SettingsDialog.tags.delete')}</span>
               </DropdownMenuItem>
            </DropdownMenuContent>
         </DropdownMenu>
      </div>
   );

   const newButton = (
      <Button className="w-full h-12 justify-start text-base" onClick={createNew}>
         <Plus className="mr-3 h-5 w-5 shrink-0" />
         <span>{t('SettingsDialog.tags.newTag')}</span>
      </Button>
   );
   const importButton = (
      <Button variant="outline" className="w-full h-12 justify-start text-base" onClick={() => importInputRef.current?.click()}>
         <Download className="mr-3 h-5 w-5 shrink-0" />
         <span>{t('SettingsDialog.tags.import')}</span>
      </Button>
   );
   const exportAllButton = (
      <Button variant="outline" className="w-full h-12 justify-start text-base" onClick={handleExportAll}>
         <Upload className="mr-3 h-5 w-5 shrink-0" />
         <span>{t('SettingsDialog.tags.exportAll')}</span>
      </Button>
   );
   const importLibraryButton = (
      <Button variant="outline" className="w-full h-12 justify-start text-base" onClick={() => libraryImportInputRef.current?.click()}>
         <Download className="mr-3 h-5 w-5 shrink-0" />
         <span>{t('SettingsDialog.tags.importLibrary')}</span>
      </Button>
   );

   return (
      <>
         {tags.length > 0 ? (
            <div className="space-y-2">
               <div className="space-y-2">{tags.map(renderRow)}</div>
               {newButton}
               {exportAllButton}
               {importButton}
               {importLibraryButton}
            </div>
         ) : (
            <div className="space-y-2">
               <p className="text-sm text-muted-foreground">{t('SettingsDialog.tags.empty')}</p>
               {newButton}
               {importButton}
               {importLibraryButton}
            </div>
         )}

         <DeletedTagsSection deletedTags={deletedTags} onRestore={(id) => void restore(id)} onPurge={(id) => void purge(id)} />

         {mergeSource && <MergeTagDialog key={mergeSource.id} loser={mergeSource} tags={tags} onClose={() => setMergeSource(null)} />}

         <form ref={importFormRef} className="hidden">
            <input type="file" ref={importInputRef} onChange={handleImportSelected} accept={ACCEPT_TAG_IMPORT} />
         </form>
         <form ref={libraryImportFormRef} className="hidden">
            <input type="file" ref={libraryImportInputRef} onChange={handleLibraryImportSelected} accept={ACCEPT_TAG_IMPORT} />
         </form>
      </>
   );
}
