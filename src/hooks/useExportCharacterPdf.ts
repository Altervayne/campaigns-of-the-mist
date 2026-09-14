// Exports the active character sheet as a PDF. The @react-pdf/renderer engine is pulled in only on the first
// call (dynamic import) so it never weighs on startup; a MistSpinner toast shows while the blob renders.

// -- React Imports --
import { useState, useCallback, createElement } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Component Imports --
import { MistSpinner } from '@/components/molecules/MistSpinner';

// -- Utils Imports --
import { generateExportFilename, triggerBlobDownload } from '@/lib/utils/export-import';

// -- Store Imports --
import { useCharacterStore } from '@/lib/stores/characterStore';

export function useExportCharacterPdf() {
   const { t } = useTranslation();
   const character = useCharacterStore((state) => state.character);
   const [isGenerating, setIsGenerating] = useState(false);

   const exportCharacterPdf = useCallback(async (opts?: { printerFriendly?: boolean }) => {
      if (!character) {
         toast.error(t('Notifications.character.exportFailedNoChar'));
         return;
      }

      setIsGenerating(true);
      const toastId = toast.loading(t('Notifications.character.pdfGenerating'), {
         icon: createElement(MistSpinner, { size: 18 }),
      });
      try {
         const { renderCharacterPdf } = await import('@/lib/pdfExport/renderCharacterPdf');
         const blob = await renderCharacterPdf(character, opts);
         const fileName = generateExportFilename(character.game, 'FULL_CHARACTER_SHEET', character.name);
         // Distinguish the two variants on disk so a printer copy doesn't overwrite the full-color one.
         const suffixed = opts?.printerFriendly ? `${fileName}-print` : fileName;
         triggerBlobDownload(`${suffixed}.pdf`, blob);
         toast.success(t('Notifications.character.pdfExported'), { id: toastId });
      } catch (error) {
         console.error('Failed to export character PDF:', error);
         toast.error(t('Notifications.general.exportError'), { id: toastId });
      } finally {
         setIsGenerating(false);
      }
   }, [character, t]);

   return { exportCharacterPdf, isGenerating };
}
