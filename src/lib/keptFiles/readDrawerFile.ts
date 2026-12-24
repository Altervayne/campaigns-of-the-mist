// -- Local Imports --
import { hashBytes } from '@/lib/assets/processImage';
import { FEATURE_DRAWER } from '@/features/drawer';
import { importFromFile, readFileAsText } from '@/lib/utils/export-import';
import { IncompatibleFileError, unreadableEnvelope } from '@/lib/utils/importCompatibility';
import { readEnvelopeHead } from './envelopeHead';

// -- Type Imports --
import type { ExportFile } from '@/lib/utils/export-import';
import type { KeptFileContent } from '@/lib/types/drawer';
import type { KeptSource } from '@/lib/utils/importCompatibility';
import type { KeptFile } from './keptFileRecords';

/*
 * What the Drawer does with a picked file: read it, or keep it as is when it is a whole export this version
 * cannot open. Anything else is refused by the reader.
 */

/** The file read, or what is known of one to keep. Throws on a file that is neither. */
export async function readDrawerFile(file: File): Promise<{ data: ExportFile } | { keptSource: KeptSource }> {
   const head = await readEnvelopeHead(file);
   const keptSource = head && unreadableEnvelope(head, !!FEATURE_DRAWER.importMap)?.keptSource;
   if (keptSource) return { keptSource };
   try {
      return { data: await importFromFile(file) };
   } catch (error) {
      if (error instanceof IncompatibleFileError && error.keptSource) return { keptSource: error.keptSource };
      throw error;
   }
}

/** What to keep a raw pdf as in a build without PDFs, or null when the file is no pdf. */
export async function rawPdfSource(file: File): Promise<KeptSource | null> {
   // Readers accept the signature anywhere in the first kilobyte.
   const start = await readFileAsText(file.slice(0, 1024));
   return start.includes('%PDF-') ? { sourceType: 'PDF', sourceVersion: null } : null;
}

/** Whether nothing in what a kept item says of its file rules out opening it. Only reading the file settles it. */
export function mayOpenKeptFile({ sourceType, sourceVersion }: KeptFileContent): boolean {
   // Only a raw pdf has no version, and an export of that type is never opened.
   if (sourceType === 'PDF') return sourceVersion === null && !!FEATURE_DRAWER.importPdf;
   return !unreadableEnvelope({ fileType: sourceType, version: sourceVersion }, !!FEATURE_DRAWER.importMap);
}

/** Hashes a file and pairs its bytes with what its drawer item says about it. */
export async function toKeptFile(file: File, { sourceType, sourceVersion }: KeptSource): Promise<KeptFile> {
   const bytes = await file.arrayBuffer();
   const hash = await hashBytes(bytes);
   const byteSize = bytes.byteLength;
   return {
      content: { sourceType, sourceVersion, payloadHash: hash, byteSize, fileName: file.name },
      // The bytes that were hashed, not the file on disk, which can change.
      file: { hash, blob: new Blob([bytes]), byteSize },
   };
}
