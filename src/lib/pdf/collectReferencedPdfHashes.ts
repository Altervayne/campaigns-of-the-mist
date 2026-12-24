// -- Local Imports --
import { readStoredReferences } from '@/lib/storedContent/readStoredReferences';

// -- Type Imports --
import type { StoredReferences } from '@/lib/storedContent/classifyStoredContent';

/*
 * The "mark" side of PDF garbage collection: a parallel of the image
 * `collectReferencedAssetHashes`, against `pdfAssets` only. A PDF asset hash is referenced
 * from exactly two roots - a saved `PDF` drawer item's `content.assetHash` and a WORKING
 * `pdfDocs` row's `assetHash` - and nowhere else this build can read. A portal targets a PDF
 * by id and does not own the blob (same rule as note references).
 */

/**
 * Collects every PDF asset hash currently referenced in stored data: every saved `PDF` drawer
 * item's `assetHash` and every working `pdfDocs` row's `assetHash` (an unsaved open PDF's blob
 * would be reclaimed if the sweep never saw its hash).
 *
 * @param stored - What the stored content references. A sweep passes the one it checked for a hold.
 * @returns The set of referenced hashes. Anything in `pdfAssets` NOT in this set is an orphan
 *   candidate for the sweep (subject to the grace window).
 */
export async function collectReferencedPdfHashes(stored?: StoredReferences): Promise<Set<string>> {
   const { pdfFiles, anyStore } = stored ?? (await readStoredReferences());
   return new Set([...pdfFiles, ...anyStore]);
}
