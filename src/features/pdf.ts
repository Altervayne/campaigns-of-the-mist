// -- Local Imports --
import { importPdfFile } from '@/lib/pdf/importPdfFile';
import { isPeriodicPdfSweepWarranted, runPdfSweep } from '@/lib/pdf/pdfGarbageCollector';
import { exportPdfMarkup } from '@/lib/pdf/pdfMarkupTransfer';
import { importPdf } from '@/lib/pdf/pdfRepository';
import { pdfKind } from '@/lib/workspaceKind/pdfKind';

// -- Type Imports --
import type { Feature } from './feature';

/** PDFs: the reader and its annotations. Exporting a character sheet to PDF is not part of it. */
export const pdfFeature: Feature = {
   kind: pdfKind,
   loadView: () => import('@/components/organisms/pdf/PdfView').then((m) => ({ default: m.PdfView })),
   drawer: { importPdf: importPdfFile, restorePdf: importPdf, exportPdfMarkup },
   sweeps: [{ isWarranted: isPeriodicPdfSweepWarranted, run: runPdfSweep }],
};
