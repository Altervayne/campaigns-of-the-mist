// Sets the active body surface for the subtree. A view wraps its faces in this so CardFace and the tag rows
// inside resolve the card's own palette.

import type { ReactNode } from 'react';
import type { Surface } from '@/lib/pdfExport/pdfExportPalettes';
import { SurfaceContext } from './surfaceStyles';

export function SurfaceProvider({ surface, children }: { surface: Surface; children: ReactNode }) {
   return <SurfaceContext.Provider value={surface}>{children}</SurfaceContext.Provider>;
}
