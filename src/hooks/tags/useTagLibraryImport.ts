// -- React Imports --
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

// -- Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { isExportedTagLibrary } from '@/lib/utils/export-import';

// -- Store Imports --
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Data Layer Imports --
import { resolveOrCreateTagDefinition } from '@/lib/tags/tagPortability';

// -- Type Imports --
import type { ExportFile, ExportedTagLibrary } from '@/lib/utils/export-import';

/**
 * Imports a whole tag LIBRARY file, on top of the single-tag import. Given an already-parsed envelope: each
 * entry resolves by identity through the shared `resolveOrCreateTagDefinition` - a same-name active tag is
 * re-linked (its appearance left untouched), else a fresh tag is added from the definition. A bad entry logs
 * and is skipped so it never blocks the rest (user-data safe; never destructive). Reconciles the store once
 * at the end (the repository helper writes outside it) and toasts a created/re-linked summary.
 */
export function useTagLibraryImport() {
   const { t } = useTranslation();

   return useCallback(async (file: ExportFile): Promise<void> => {
      if (!isExportedTagLibrary(file)) {
         toast.error(t('Notifications.general.importFailed'));
         return;
      }
      const content = file.content as ExportedTagLibrary;
      let created = 0;
      let relinked = 0;
      for (const def of content.tags) {
         try {
            const result = await resolveOrCreateTagDefinition(def);
            if (result.created) created += 1;
            else relinked += 1;
         } catch (error) {
            console.error(`Tag library import: failed to resolve tag "${def?.name}":`, error);
         }
      }
      await useTagsStore.getState().actions.reload();
      toast.success(t('Notifications.tag.libraryImported', { created, relinked }));
   }, [t]);
}
