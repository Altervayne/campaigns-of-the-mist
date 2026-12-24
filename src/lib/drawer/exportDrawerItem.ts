// -- Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { FEATURE_DRAWER } from '@/features/drawer';
import { deriveExportHandle, exportPdfBytes, exportToFile, generateExportFilename, toExportableItemContent } from '@/lib/utils/export-import';
import { hasAnnotations } from '@/lib/pdf/annotations';
import { downloadKeptFile } from '@/lib/keptFiles/keptFileActions';
import { collectExportedTags } from '@/lib/tags/tagPortability';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { DrawerItem, MapReferenceContent } from '@/lib/types/drawer';
import type { PdfDocument } from '@/lib/types/pdf';

/**
 * Exports one drawer item and toasts the outcome. A PDF downloads its original raw file (no `.cotm`
 * envelope, no annotations baked in, any size) named after the item, and a file kept as is under its own name; every other type rides the `.cotm`
 * export envelope. Shared by the desktop and mobile drawer menus so the branch and its toasts stay in one place.
 */
export async function exportDrawerItem(item: Pick<DrawerItem, 'id' | 'content' | 'type' | 'game' | 'name'>, t: TFunction): Promise<void> {
   const { content, type, game, name } = item;
   try {
      if (type === 'PDF') {
         await exportPdfBytes(content as PdfDocument, name);
         toast.success(t('Notifications.pdf.exported'));
         return;
      }

      if (type === 'KEPT_FILE') {
         if (await downloadKeptFile(item)) toast.success(t('Notifications.drawer.itemExported'));
         else toast(t('Notifications.drawer.keptFileMissing'));
         return;
      }

      if (type === 'MAP') {
         // A MAP item is a reference; its `.cotm` reads the tree from the repositories by root id. The item id
         // carries the map's own drawer-item tag membership alongside its locations' tags.
         if (!FEATURE_DRAWER.exportMap) {
            toast.error(t('Notifications.general.exportError'));
            return;
         }
         await FEATURE_DRAWER.exportMap((content as MapReferenceContent).rootMapId, item.id);
         toast.success(t('Notifications.drawer.itemExported'));
         return;
      }

      const exportable = toExportableItemContent(type, content);
      if (!exportable) return;
      const handle = deriveExportHandle(exportable, name);
      const fileName = generateExportFilename(game, type, handle);
      // Carry the item's tag membership so the share re-applies its tags on import.
      const tags = await collectExportedTags([{ entityType: 'drawerItem', entityId: item.id }]);
      await exportToFile(exportable, type, game, fileName, undefined, tags);
      toast.success(t('Notifications.drawer.itemExported'));
   } catch (error) {
      console.error('Drawer item export failed:', error);
      toast.error(t('Notifications.general.exportError'));
   }
}

/** Whether a drawer item is a PDF carrying markup this build can export - the gate for the "export annotations" action. */
export function canExportPdfMarkup(item: Pick<DrawerItem, 'content' | 'type'>): boolean {
   return !!FEATURE_DRAWER.exportPdfMarkup && item.type === 'PDF' && hasAnnotations(item.content as PdfDocument);
}

/**
 * Exports a PDF drawer item's ANNOTATIONS as a bytes-free `.cotm` markup file (no PDF bytes, the
 * licensing-safe share path) and toasts. No-op for a non-PDF item, and without the PDF feature.
 */
export function exportDrawerItemMarkup(item: Pick<DrawerItem, 'content' | 'type' | 'name'>, t: TFunction): void {
   const { exportPdfMarkup } = FEATURE_DRAWER;
   if (item.type !== 'PDF' || !exportPdfMarkup) return;
   try {
      exportPdfMarkup(item.content as PdfDocument, item.name);
      toast.success(t('Notifications.pdf.markupExported'));
   } catch (error) {
      console.error('PDF markup export failed:', error);
      toast.error(t('Notifications.general.exportError'));
   }
}
