// Renders a character to a PDF Blob. This module pulls in @react-pdf/renderer and the print-view components,
// so it is only ever reached through a dynamic import (see useExportCharacterPdf) to keep the engine lazy.

import { pdf } from '@react-pdf/renderer';
import { CharacterPdfDocument } from '@/components/organisms/pdfExport/CharacterPdfDocument';
import { resolveCharacterPortrait } from './resolveCharacterPortrait';
import type { Character } from '@/lib/types/character';

/** Resolves the portrait, builds the document, and returns the rendered PDF blob. Printer-friendly renders
 *  the white-paper variant (color kept only as header/accent/hexagon), for a low-ink print. */
export async function renderCharacterPdf(character: Character, opts?: { printerFriendly?: boolean }): Promise<Blob> {
   const portraitUri = await resolveCharacterPortrait(character);
   return pdf(<CharacterPdfDocument character={character} portraitUri={portraitUri} printerFriendly={opts?.printerFriendly} />).toBlob();
}
