// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { PdfRecord } from '@/lib/pdf/pdfRecords';
import type { PdfDocument } from '@/lib/types/pdf';

/*
 * PDFs in a restore. A backup carries no pdf files, so the ones on this device are all there is: they stay, and
 * the next cleanup removes those nothing uses. A restored pdf whose file is not here is given no file
 * (`assetHash: null`), so opening it asks for one.
 */

/** The hash of every pdf file on this device, read from the keys without loading one. */
export async function listPdfFilesHere(): Promise<Set<string>> {
   return new Set((await drawerDatabase.pdfAssets.toCollection().primaryKeys()) as string[]);
}

const withFileHere = <T extends Pick<PdfDocument, 'assetHash'>>(pdf: T, here: ReadonlySet<string>): T =>
   pdf.assetHash && !here.has(pdf.assetHash) ? { ...pdf, assetHash: null } : pdf;

export const restorePdfRow = (row: PdfRecord, here: ReadonlySet<string>): PdfRecord => withFileHere(row, here);

/** A saved pdf in the Drawer has its own copy of the hash. Any other item is returned as is. */
export function restorePdfItem(item: DrawerItemRecord, here: ReadonlySet<string>): DrawerItemRecord {
   if (item.type !== 'PDF' || !item.content) return item;
   return { ...item, content: withFileHere(item.content as PdfDocument, here) };
}
