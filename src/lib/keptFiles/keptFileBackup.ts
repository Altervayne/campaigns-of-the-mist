// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { buildKeptFileChannel, decodeKeptFile } from './keptFileChannel';
import { hasKeptFile, keptFileHashesOf } from './keptFileRepository';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { KeptFileContent } from '@/lib/types/drawer';
import type { KeptFileInput } from './keptFileRecords';

/*
 * The kept files of a full backup. A kept file can be the only copy the user has, so unlike a pdf its bytes are
 * archived. One that does not fit is left out and named, and its item comes back saying its file is missing.
 */

/** A kept file as a backup carries it. */
export interface KeptFileBackupRow {
   hash: string;
   base64: string;
}

const listKeptItems = (): Promise<DrawerItemRecord[]> => db.items.where('type').equals('KEPT_FILE').toArray();

/** The rows for the files drawer items use, as many as fit beside the `used` base64 characters. */
export async function buildKeptFileRows(used: number): Promise<KeptFileBackupRow[]> {
   const channel = await buildKeptFileChannel(keptFileHashesOf(await listKeptItems()), used);
   return Object.entries(channel).map(([hash, { base64 }]) => ({ hash, base64 }));
}

/** The names of the items whose stored file is not among `rows`. */
export async function namesLeftOutOfBackup(rows: readonly unknown[] = []): Promise<string[]> {
   const carried = new Set((rows as KeptFileBackupRow[]).map(({ hash }) => hash));
   const names: string[] = [];
   for (const { name, content } of await listKeptItems()) {
      const { payloadHash } = content as KeptFileContent;
      if (!carried.has(payloadHash) && (await hasKeptFile(payloadHash))) names.push(name);
   }
   return names;
}

/** Decodes a backup's rows, dropping any whose bytes do not match their hash. A backup from before the store has none. */
export async function readKeptFileRows(rows: readonly unknown[] = []): Promise<KeptFileInput[]> {
   const files: KeptFileInput[] = [];
   for (const row of rows as Partial<KeptFileBackupRow>[]) {
      const file = typeof row?.hash === 'string' ? await decodeKeptFile(row.hash, row.base64) : null;
      if (file) files.push(file);
      else console.warn(`Backup: kept file ${row?.hash} does not match its hash; not restored.`);
   }
   return files;
}
