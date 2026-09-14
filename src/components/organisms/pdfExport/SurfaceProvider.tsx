// Sets the active body surface for the subtree. A view wraps its faces in this so CardFace and the tag rows
// inside resolve the card's own palette.

import type { ReactNode } from 'react';
import type { Surface } from '@/lib/pdfExport/pdfExportPalettes';
import { SurfaceContext, PrintModeContext } from './surfaceStyles';

export function SurfaceProvider({ surface, children }: { surface: Surface; children: ReactNode }) {
   return <SurfaceContext.Provider value={surface}>{children}</SurfaceContext.Provider>;
}

// Sets printer-friendly mode for the subtree. Wraps each page's content so its card views resolve the
// white-paper variant; react-pdf disallows a provider between <Document> and <Page>, so it lives inside <Page>.
export function PrintModeProvider({ value, children }: { value: boolean; children: ReactNode }) {
   return <PrintModeContext.Provider value={value}>{children}</PrintModeContext.Provider>;
}
