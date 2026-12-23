/*
 * The PDF palette group, offered while a pdf instance is active.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Import, Save, Pencil, PanelLeft, Highlighter, MessagesSquare, Search } from 'lucide-react';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { exportPdfMarkup } from '@/lib/pdf/pdfMarkupTransfer';
import { hasAnnotations } from '@/lib/pdf/annotations';

// -- Store and Hook Imports --
import { useAppGeneralStateActions } from '@/lib/stores/appGeneralStateStore';
import { useActivePdfInstance } from '@/lib/pdf/ActivePdfStoreContext';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';
import type { useSaveToDrawer } from '@/hooks/useSaveToDrawer';

export function usePdfCommands(savePdfToDrawer: ReturnType<typeof useSaveToDrawer>['savePdfToDrawer']): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { t: tNotifications } = useTranslation();
   const { requestPdfMarkupApply } = useAppGeneralStateActions();
   const activePdf = useActivePdfInstance();

   // Export the active pdf's ANNOTATIONS as a bytes-free markup file (no PDF bytes) - the licensing-safe share path.
   const handleExportPdfMarkup = () => {
      const doc = activePdf?.getState().doc;
      if (!doc) return;
      try {
         exportPdfMarkup(doc, doc.title);
         toast.success(tNotifications('Notifications.pdf.markupExported'));
      } catch {
         toast.error(tNotifications('Notifications.general.exportError'));
      }
   };

   return [
      // Gated on an active pdf tab; both drive the active pdf instance's own markup state.
      ...(activePdf ? [
         { id: 'savePdfToDrawer', scope: 'pdf' as const, label: t('CommandPalette.commands.savePdfToDrawer'), keywords: ['save', 'drawer', 'store', 'persist', 'pdf'], icon: Save, group: t('CommandPalette.groups.export'), action: savePdfToDrawer },
         { id: 'pdfToggleMarkup', scope: 'pdf' as const, label: t('CommandPalette.commands.pdfToggleMarkup'), keywords: ['pdf', 'markup', 'annotate', 'draw', 'mark', 'notes'], icon: Pencil, group: t('CommandPalette.groups.pdf'), action: () => { const state = activePdf.getState(); state.actions.setMarkupMode(state.markupMode === 'markup' ? 'read' : 'markup'); } },
         { id: 'pdfToggleComments', scope: 'pdf' as const, label: t('CommandPalette.commands.pdfToggleComments'), keywords: ['pdf', 'comments', 'notes', 'panel', 'annotations'], icon: MessagesSquare, group: t('CommandPalette.groups.pdf'), action: () => activePdf.getState().actions.toggleCommentsPanel() },
         { id: 'pdfToggleNav', scope: 'pdf' as const, label: t('CommandPalette.commands.pdfToggleNav'), keywords: ['pdf', 'outline', 'thumbnails', 'navigation', 'sidebar', 'panel', 'bookmarks', 'pages', 'contents'], icon: PanelLeft, group: t('CommandPalette.groups.pdf'), action: () => activePdf.getState().actions.toggleNavPanel() },
         { id: 'pdfFind', scope: 'pdf' as const, label: t('CommandPalette.commands.pdfFind'), keywords: ['pdf', 'search', 'find', 'text', 'lookup', 'query'], icon: Search, group: t('CommandPalette.groups.pdf'), action: () => activePdf.getState().actions.openSearch() },
         // Apply a shared markup file onto this pdf; the reader opens the picker + Add/Replace dialog.
         { id: 'pdfApplyMarkup', scope: 'pdf' as const, label: t('CommandPalette.commands.pdfApplyMarkup'), keywords: ['pdf', 'apply', 'markup', 'annotations', 'import', 'marks', 'share'], icon: Import, group: t('CommandPalette.groups.pdf'), action: requestPdfMarkupApply },
         // Export this pdf's annotations as a bytes-free share file; only when there's markup to share.
         ...(hasAnnotations(activePdf.getState().doc) ? [
            { id: 'pdfExportMarkup', scope: 'pdf' as const, label: t('CommandPalette.commands.pdfExportMarkup'), keywords: ['pdf', 'export', 'markup', 'annotations', 'share', 'marks'], icon: Highlighter, group: t('CommandPalette.groups.pdf'), action: handleExportPdfMarkup },
         ] : []),
      ] : []),
   ];
}
