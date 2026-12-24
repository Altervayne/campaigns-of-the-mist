// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { recordToPdfDocument } from './pdfRecords';

// -- Type Imports --
import type { PdfDocument } from '@/lib/types/pdf';

/**
 * Lists EVERY working pdf aggregate, for the asset GC's reference scans (an unsaved open pdf's cover and
 * bytes would be reclaimed if the sweeps never saw their hashes). Reads the whole `pdfDocs` table; the sweeps
 * run rarely, so the full read is fine. Apart from the pdf repository because the image sweep needs it in a
 * build without the reader too.
 */
export async function listAllPdfs(): Promise<PdfDocument[]> {
   const records = await db.pdfDocs.toArray();
   return records.map(recordToPdfDocument);
}
