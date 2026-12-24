// -- Type Imports --
import type { KeptFileContent } from '@/lib/types/drawer';

/**
 * One row per file kept as is in the `keptFiles` store (Dexie `version(15)`).
 *
 * Content-addressed: the primary key `hash` is the SHA-256 of the original bytes, so the same file kept twice is
 * one row. The blob is never read, parsed or rewritten, only handed back.
 */
export interface KeptFileRecord {
   /** Primary key: SHA-256 of the original bytes, as a hex string. */
   hash: string;
   /** The original bytes, stored natively. */
   blob: Blob;
   /** `blob.size`, denormalized for cheap footprint math without loading the blob. */
   byteSize: number;
   /** Epoch milliseconds the row was last written; powers the GC grace window. */
   createdAt: number;
}

/** A file ready to be stored. The hash is computed before any transaction opens. */
export type KeptFileInput = Omit<KeptFileRecord, 'createdAt'>;

/** A file to keep, with what its drawer item says about it. */
export interface KeptFile {
   content: KeptFileContent;
   file: KeptFileInput;
}
