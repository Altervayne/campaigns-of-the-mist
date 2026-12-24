// -- Type Imports --
import type { DrawerItemContent } from '@/lib/types/drawer';
import type { PdfDocument } from '@/lib/types/pdf';

/**
 * Whether a drawer item's content is a {@link PdfDocument}. A PDF carries `assetHash` +
 * `pageCount` and none of the other content kinds' discriminants (a character's `cards`, a
 * board's `items`, a note's `body`, a card's `details`), so the shape alone identifies it.
 */
export function isPdfContent(content: DrawerItemContent): content is PdfDocument {
   return (
      typeof (content as PdfDocument).assetHash === 'string' &&
      typeof (content as PdfDocument).pageCount === 'number' &&
      !('cards' in content) &&
      !('body' in content) &&
      !('details' in content)
   );
}
