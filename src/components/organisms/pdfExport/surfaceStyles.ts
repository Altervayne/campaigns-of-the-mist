// Active body surface for the PDF card tree, carried via React context so every primitive resolves its own
// palette. The default is the light parchment surface, so Legends / City-light cards and the trackers render
// unchanged without wrapping. @react-pdf/renderer runs a React reconciler, so context + hooks work at render.

import { createContext, useContext } from 'react';
import { LIGHT, type Surface } from '@/lib/pdfExport/pdfExportPalettes';
import { makeStyles } from './pdfStyles';

export const SurfaceContext = createContext<Surface>(LIGHT);

/** The memoized StyleSheet for the surface in context. */
export function useSurfaceStyles(): ReturnType<typeof makeStyles> {
   return makeStyles(useContext(SurfaceContext));
}

/** The active surface's raw color roles, for the few spots that need a hex (an SVG stroke). */
export function useSurface(): Surface {
   return useContext(SurfaceContext);
}

// Printer-friendly mode, carried alongside the surface so each card view can swap its color style for the
// white-paper variant before it resolves its surface. Default off (full-color export).
export const PrintModeContext = createContext<boolean>(false);

/** Whether the document is rendering in printer-friendly mode. */
export function usePrinterFriendly(): boolean {
   return useContext(PrintModeContext);
}
