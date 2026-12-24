// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { hashBytes } from '@/lib/assets/processImage';
import { base64ToBytes, blobToBase64 } from '@/lib/utils/export-import';
import { base64Length, EMBEDDED_BASE64_LIMIT } from './embeddedFileLimit';
import { getKeptFile } from './keptFileRepository';

// -- Type Imports --
import type { KeptFileInput } from './keptFileRecords';

/*
 * The files kept as is, as an exported file carries them: base64 by hash. Folder exports, whole Drawer exports
 * and full backups share it, with the one limit on how much a file can hold.
 */

/** The bytes of kept files, by hash. */
export type KeptFileChannel = Record<string, { base64: string }>;

/**
 * Encodes the stored files under `hashes`, the smallest first, until the limit is reached. `used` is the base64
 * the export already carries. A hash without a row, or that no longer fits, is absent from the result.
 */
export async function buildKeptFileChannel(hashes: readonly string[], used: number): Promise<KeptFileChannel> {
   const sizes = new Map<string, number>();
   await db.keptFiles.where('hash').anyOf([...hashes]).each(({ hash, blob }) => void sizes.set(hash, base64Length(blob.size)));

   const channel: KeptFileChannel = {};
   let total = used;
   for (const [hash, length] of [...sizes].sort(([, a], [, b]) => a - b)) {
      if (total + length > EMBEDDED_BASE64_LIMIT) break;
      const row = await getKeptFile(hash);
      if (!row) continue;
      channel[hash] = { base64: await blobToBase64(row.blob) };
      total += length;
   }
   return channel;
}

/** Decodes one carried file, or null when its bytes are not the ones its hash stands for. */
export async function decodeKeptFile(hash: string, base64: unknown): Promise<KeptFileInput | null> {
   if (typeof base64 !== 'string') return null;
   try {
      const { buffer } = base64ToBytes(base64);
      if ((await hashBytes(buffer)) !== hash) return null;
      return { hash, blob: new Blob([buffer]), byteSize: buffer.byteLength };
   } catch {
      return null;
   }
}
