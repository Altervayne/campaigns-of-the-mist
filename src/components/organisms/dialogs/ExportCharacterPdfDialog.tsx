// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';

// -- Component Imports --
import { MistSpinner } from '@/components/molecules/MistSpinner';

// -- Store and Hook Imports --
import { useAppGeneralStateStore, useAppGeneralStateActions } from '@/lib/stores/appGeneralStateStore';
import { useExportCharacterPdf } from '@/hooks/useExportCharacterPdf';

/*
 * The character PDF export dialog: opened by the sidebar "Export PDF" action and the palette's
 * exportCharacterPdf command. A "Printer-friendly" toggle picks the low-ink white-paper variant (game colors
 * kept only as accents). Export renders + downloads, then closes; the button shows the generating state and
 * disables while the blob renders. The last toggle choice is remembered per browser.
 */

const PRINTER_FRIENDLY_KEY = 'cotm:exportPdf:printerFriendly';

/** Reads the remembered printer-friendly choice; defaults to off, tolerant of unavailable storage. */
function readPrinterFriendly(): boolean {
   try {
      return localStorage.getItem(PRINTER_FRIENDLY_KEY) === 'true';
   } catch {
      return false;
   }
}

export function ExportCharacterPdfDialog() {
   const { t } = useTranslation();
   const isOpen = useAppGeneralStateStore((state) => state.isExportPdfDialogOpen);
   const { setExportPdfDialogOpen } = useAppGeneralStateActions();
   const { exportCharacterPdf, isGenerating } = useExportCharacterPdf();

   const [printerFriendly, setPrinterFriendly] = useState(readPrinterFriendly);

   const handlePrinterFriendlyChange = (value: boolean) => {
      setPrinterFriendly(value);
      try {
         localStorage.setItem(PRINTER_FRIENDLY_KEY, String(value));
      } catch {
         // A private/blocked store just means the choice isn't remembered next time.
      }
   };

   const handleExport = async () => {
      await exportCharacterPdf({ printerFriendly });
      setExportPdfDialogOpen(false);
   };

   return (
      <Dialog open={isOpen} onOpenChange={setExportPdfDialogOpen}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>{t('ExportPdfDialog.title')}</DialogTitle>
               <DialogDescription>{t('ExportPdfDialog.description')}</DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-1.5 py-2">
               <div className="flex items-center justify-between gap-4">
                  <Label htmlFor="export-pdf-printer-friendly" className="cursor-pointer">
                     {t('ExportPdfDialog.printerFriendlyLabel')}
                  </Label>
                  <Switch
                     id="export-pdf-printer-friendly"
                     checked={printerFriendly}
                     onCheckedChange={handlePrinterFriendlyChange}
                     className="cursor-pointer"
                  />
               </div>
               <p className="text-xs text-muted-foreground">{t('ExportPdfDialog.printerFriendlyHint')}</p>
            </div>

            <DialogFooter>
               <Button variant="outline" className="cursor-pointer" onClick={() => setExportPdfDialogOpen(false)}>
                  {t('Common.cancel')}
               </Button>
               <Button className="cursor-pointer" disabled={isGenerating} onClick={handleExport}>
                  {isGenerating && <MistSpinner size={16} />}
                  {isGenerating ? t('ExportPdfDialog.generating') : t('ExportPdfDialog.exportButton')}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}
