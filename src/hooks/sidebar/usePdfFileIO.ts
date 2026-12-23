// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { exportPdfBytes } from '@/lib/utils/export-import';
import { hasAnnotations } from '@/lib/pdf/annotations';
import { exportPdfMarkup } from '@/lib/pdf/pdfMarkupTransfer';
import { getActivePdfStore } from '@/lib/pdf/pdfStoreRegistry';

// -- Store Imports --
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';

/** The file commands of a pdf: export the original, export its markup, and apply a markup file. */
export function usePdfFileIO() {
   const { t } = useTranslation();

   // The raw original file, straight from the pdf asset store; annotations ride the separate markup export.
   const exportFile = async () => {
      const doc = getActivePdfStore()?.getState().doc;
      if (!doc) return;
      try {
         await exportPdfBytes(doc, doc.title);
         toast.success(t('Notifications.pdf.exported'));
      } catch {
         toast.error(t('Notifications.general.exportError'));
      }
   };

   // The markup-only file. An unmarked PDF has nothing to write, so it reports rather than downloading empty.
   const exportAnnotations = () => {
      const doc = getActivePdfStore()?.getState().doc;
      if (!doc) return;
      if (!hasAnnotations(doc)) {
         toast(t('Notifications.pdf.noAnnotations'));
         return;
      }
      try {
         exportPdfMarkup(doc, doc.title);
         toast.success(t('Notifications.pdf.markupExported'));
      } catch {
         toast.error(t('Notifications.general.exportError'));
      }
   };

   // The reader owns the picker and the Add/Replace dialog; this flag asks it to open them.
   const applyAnnotations = () => useAppGeneralStateStore.getState().actions.requestPdfMarkupApply();

   return { exportFile, exportAnnotations, applyAnnotations };
}
