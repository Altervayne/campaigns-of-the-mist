// The print-view registry contract. A view builds the open-card faces for one card; the assembler packs
// those faces into pages. Mirrors resolveCardComponent: one place maps (cardType, game) to a view.

import type { Card } from '@/lib/types/character';

/** One rendered face with its target width (points). A flip-card yields two; a single-face card one. */
export interface PdfFace {
   w: number;
   node: React.ReactNode;
}

/** One packable unit the assembler lays out: a card's open faces, a portrait, or a tracker card. */
export interface PdfUnit {
   key: string;
   faces: PdfFace[];
}

/** Ambient data a view may need beyond the card itself (resolved once by the assembler). */
export interface PdfViewContext {
   /** A resolved `data:` URI for the sheet portrait, or `null` for an empty frame. */
   portraitUri: string | null;
}

export interface PdfCardView {
   /** Stable identifier, for debugging and registry tests. */
   id: string;
   buildFaces: (card: Card, ctx: PdfViewContext) => PdfFace[];
}
