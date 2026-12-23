// -- Local Imports --
import { pdfKind } from '@/lib/workspaceKind/pdfKind';

// -- Type Imports --
import type { Feature } from './feature';

/** PDFs: the reader and its annotations. Exporting a character sheet to PDF is not part of it. */
export const pdfFeature: Feature = {
   kind: pdfKind,
   loadView: () => import('@/components/organisms/pdf/PdfView').then((m) => ({ default: m.PdfView })),
};
