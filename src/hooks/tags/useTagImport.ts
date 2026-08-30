// -- React Imports --
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

// -- Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { isExportedTag } from '@/lib/utils/export-import';

// -- Store Imports --
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Type Imports --
import type { ExportFile, ExportedTag } from '@/lib/utils/export-import';

/**
 * The one place a tag is imported, shared by every entry point (manager button, any future drop). Given an
 * already-parsed envelope: if it's a tag, add a fresh library entry from its DEFINITION (never any membership)
 * and return its id (for reveal); otherwise report failure and return null.
 *
 * Any image's bytes rode the envelope's `assets` map and were already re-stored through `storeAsset`
 * (dedup-aware) by `importFromFile` before it resolved, so the asset is present here; the new entry keeps it.
 */
export function useTagImport() {
   const { t } = useTranslation();

   return useCallback(async (file: ExportFile): Promise<string | null> => {
      if (!isExportedTag(file)) {
         toast.error(t('Notifications.general.importFailed'));
         return null;
      }
      const content = file.content as ExportedTag;
      const record = await useTagsStore.getState().actions.create({
         name: content.name,
         icon: content.icon,
         imageAssetHash: content.imageAssetHash,
         description: content.description,
         color: content.color,
         display: content.display,
      });
      toast.success(t('Notifications.tag.imported'));
      return record.id;
   }, [t]);
}
