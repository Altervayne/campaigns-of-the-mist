// -- React Imports --
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

// -- Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { isExportedTag } from '@/lib/utils/export-import';

// -- Store Imports --
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Data Layer Imports --
import { findActiveTagByIdentity } from '@/lib/tags/tagRepository';

// -- Type Imports --
import type { ExportFile, ExportedTag } from '@/lib/utils/export-import';

/**
 * The one place a tag is imported, shared by every entry point (manager button, any future drop). Given an
 * already-parsed envelope: if it's a tag, re-link to the existing library entry of the same identity (no
 * duplicate), else add a fresh entry from its DEFINITION (never any membership); returns the resolved id (for
 * reveal), or null on failure.
 *
 * Any image's bytes rode the envelope's `assets` map and were already re-stored through `storeAsset`
 * (dedup-aware) by `importFromFile` before it resolved, so the asset is present here; a newly-created entry
 * keeps it (a re-link leaves the existing entry's appearance untouched).
 */
export function useTagImport() {
   const { t } = useTranslation();

   return useCallback(async (file: ExportFile): Promise<string | null> => {
      if (!isExportedTag(file)) {
         toast.error(t('Notifications.general.importFailed'));
         return null;
      }
      const content = file.content as ExportedTag;
      // Re-link to a same-identity entry instead of forking a duplicate; identity is the normalized name only.
      const existing = await findActiveTagByIdentity(content.name);
      if (existing) {
         toast.success(t('Notifications.tag.alreadyInLibrary'));
         return existing.id;
      }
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
