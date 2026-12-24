// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { APP_VERSION } from '@/lib/config';
import { isFromNewerVersion } from '@/lib/utils/importCompatibility';
import { blobToBase64, downloadTextFile, rehydrateEmbeddedAssets, rehydrateEmbeddedMapAssets, type EmbeddedAsset } from '@/lib/utils/export-import';
import { WORKSPACE_KEY } from '@/lib/character/workspaceSession';
import { APP_SETTINGS_STORAGE_KEY } from '@/lib/stores/appSettingsStore';
import { RECENT_COLORS_KEY } from '@/lib/recentColors';
import { sumBase64 } from '@/lib/keptFiles/embeddedFileLimit';
import { buildKeptFileRows, namesLeftOutOfBackup, readKeptFileRows } from '@/lib/keptFiles/keptFileBackup';
import { putKeptFiles } from '@/lib/keptFiles/keptFileRepository';
import { listPdfFilesHere, restorePdfItem, restorePdfRow } from './restorePdfs';

// -- Type Imports --
import type { AssetRecord } from '@/lib/assets/assetRecords';
import type { MapAssetRecord } from '@/lib/maps/mapAssetRecords';
import type { MapNode } from '@/lib/types/map';
import type { PdfRecord } from '@/lib/pdf/pdfRecords';
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';

/*
 * Full app backup: one self-contained file capturing the ENTIRE app state, and the restore that
 * replaces everything with it. Distinct from the per-entity `.cotm` export/import (which re-IDs and
 * merges) - a backup carries verbatim ids so every cross-table reference survives a restore-to-fresh-device.
 *
 * Blob-store handling is explicit, NOT inferred from iterating the table set: a native `Blob` serializes to
 * `{}` under `JSON.stringify`, so any blob store captured as plain JSON silently corrupts the backup. Every
 * blob-bearing store must be listed below as base64'd or deliberately excluded; `assertBlobTablesHandled`
 * fails loudly if a future one is neither.
 *   - base64'd (round-trip the bytes): `assets` (shared images), `mapAssets` (map source images) and
 *     `keptFiles` (files kept as is, maybe the only copy; those that do not fit are left out and named).
 *   - excluded: `mapTiles` (derived from the map source, regenerated on open) and `pdfAssets` (large; not
 *     archived, so a restore leaves the ones on the device alone - see `restorePdfs`).
 * Every other store is captured as plain JSON. `meta` is also excluded - it holds migration bookkeeping that
 * is origin-specific and wrong on a restored device. localStorage is a fixed closed set of durable keys (app
 * settings incl. custom themes, the open-tabs workspace, recent colors, and the chosen language); everything
 * else there is legacy or derived.
 */

/** Migration bookkeeping store - origin-specific, never backed up or cleared by a restore. */
const META_TABLE = 'meta';

/** The shared-image store whose rows hold native `Blob`s; base64'd on the way out, rehydrated (and re-hashed) on the way in. */
const ASSETS_TABLE = 'assets';

/** The map-source-image store; blob rows base64'd on the way out, rehydrated through `storeMapAsset` on the way in. */
const MAP_ASSETS_TABLE = 'mapAssets';

/** The store of files kept as is; its rows are built and read by `keptFileBackup`. */
const KEPT_FILES_TABLE = 'keptFiles';

/** The map-node store; restored with every oversized node's tileset reset to `pending` so tiles regenerate from the restored source. */
const MAPS_TABLE = 'maps';

/** The working-PDF store and the drawer items: a restored pdf keeps its file only when that is on this device. */
const PDF_DOCS_TABLE = 'pdfDocs';
const ITEMS_TABLE = 'items';
/** The pdf files. A restore never clears them: the backup cannot bring them back. */
const PDF_ASSETS_TABLE = 'pdfAssets';

/** Blob stores base64'd into the file and rehydrated through their re-store path (never raw `bulkAdd`, which loses the re-hash). */
export const BASE64_BLOB_TABLES: readonly string[] = [ASSETS_TABLE, MAP_ASSETS_TABLE, KEPT_FILES_TABLE];

/** Blob stores deliberately left out of the file: tiles regenerate from the source, PDF bytes are not archived. */
export const EXCLUDED_BLOB_TABLES: readonly string[] = ['mapTiles', 'pdfAssets'];

/**
 * Every store whose rows hold a native `Blob`, enumerated independently of the handling decisions above - a new
 * blob store MUST be registered here. `assertBlobTablesHandled` then forces a base64/excluded decision for it,
 * so it can never reach `JSON.stringify` as a raw row (where its blob would silently become `{}`).
 */
export const BLOB_BEARING_TABLES: readonly string[] = [ASSETS_TABLE, MAP_ASSETS_TABLE, KEPT_FILES_TABLE, 'mapTiles', 'pdfAssets'];

/**
 * Fails loudly if any blob-bearing store is neither base64'd nor explicitly excluded - the guard against a
 * future blob store being captured as plain JSON and silently serializing its blobs to `{}`. A known blob
 * table added to the schema without a decision here throws at export time rather than corrupting a backup.
 */
export function assertBlobTablesHandled(): void {
   for (const name of BLOB_BEARING_TABLES) {
      const handled = BASE64_BLOB_TABLES.includes(name) || EXCLUDED_BLOB_TABLES.includes(name);
      if (!handled) throw new Error(`Blob store "${name}" is neither base64'd nor excluded; backup would corrupt it.`);
   }
}

/** The i18next language-detector localStorage key (its default cache key). */
const I18N_LANGUAGE_KEY = 'i18nextLng';

/** The durable localStorage keys a backup captures verbatim (a closed set; legacy/derived keys are excluded). */
export const BACKUP_LOCAL_STORAGE_KEYS: readonly string[] = [
   APP_SETTINGS_STORAGE_KEY,
   WORKSPACE_KEY,
   RECENT_COLORS_KEY,
   I18N_LANGUAGE_KEY,
];

/** The backup envelope discriminant - deliberately distinct from any `.cotm` `fileType`. */
export const FULL_BACKUP_FILE_TYPE = 'FULL_BACKUP';

/** The backup file extension - distinct from `.cotm` so a full-replace backup can never be drag-drop imported. */
export const BACKUP_EXTENSION = 'cotmbak';

/** An `assets` row serialized for the file: the record minus its blob, plus the blob's bytes as base64. */
interface EmbeddedBackupAsset {
   hash: string;
   mimeType: string;
   width: number;
   height: number;
   byteSize: number;
   createdAt: number;
   base64: string;
}

/** The full-backup file envelope. `indexeddb` is keyed by store name; asset rows carry their blob as base64. */
export interface FullBackupFile {
   fileType: typeof FULL_BACKUP_FILE_TYPE;
   app: 'campaigns-of-the-mist';
   version: string;
   /** The database version the rows were read from. Absent from backups made before it was recorded. */
   databaseVersion?: number;
   createdAt: string;
   indexeddb: Record<string, unknown[]>;
   localStorage: Record<string, string>;
}

/** Every Dexie store a full wipe touches: all stores except the origin-specific `meta` bookkeeping. */
function nonMetaTables() {
   return drawerDatabase.tables.filter((table) => table.name !== META_TABLE);
}

/**
 * Clears every non-`meta` Dexie store in one transaction. The DB wipe shared by a full-backup restore and
 * "Reset app", so the two can never drift on which stores a full clear covers. `meta` is preserved:
 * clearing the migration flags would let a retained legacy blob re-import on the next load.
 */
export async function clearAllNonMetaTables(): Promise<void> {
   const tables = nonMetaTables();
   await drawerDatabase.transaction('rw', tables, async () => {
      for (const table of tables) await table.clear();
   });
}

/** Serializes an asset row for the file, replacing its blob with base64 bytes and keeping the rest verbatim. */
async function assetRowToEmbedded(record: AssetRecord): Promise<EmbeddedBackupAsset> {
   const { blob, hash, mimeType, width, height, byteSize, createdAt } = record;
   return { hash, mimeType, width, height, byteSize, createdAt, base64: await blobToBase64(blob) };
}

/** Serializes a map-asset row for the file (its `mime` maps onto the shared `mimeType` shape), blob base64'd. */
async function mapAssetRowToEmbedded(record: MapAssetRecord): Promise<EmbeddedBackupAsset> {
   const { blob, hash, mime, width, height, byteSize, createdAt } = record;
   return { hash, mimeType: mime, width, height, byteSize, createdAt, base64: await blobToBase64(blob) };
}

/**
 * Rebuilds the `Record<hash, EmbeddedAsset>` shape the rehydrate path expects from the backup's asset rows.
 * Rows without a usable base64 payload are dropped, so an old backup's corrupt empty-blob rows restore as
 * "no asset" rather than an empty-blob row (the rehydrate path re-hashes and re-stores the rest).
 */
function toEmbeddedAssetMap(rows: EmbeddedBackupAsset[]): Record<string, EmbeddedAsset> {
   const map: Record<string, EmbeddedAsset> = {};
   for (const row of rows) {
      if (typeof row.base64 !== 'string' || row.base64.length === 0) continue;
      map[row.hash] = { mimeType: row.mimeType, width: row.width, height: row.height, base64: row.base64 };
   }
   return map;
}

/**
 * Reads the entire app state into a backup envelope: every captured Dexie store (the base64 blob stores
 * encoded, the excluded blob stores and `meta` skipped) plus the durable localStorage keys, stamped with the
 * app version and a timestamp. Read-only - it never mutates.
 */
export async function buildFullBackup(): Promise<FullBackupFile> {
   assertBlobTablesHandled();
   const indexeddb: Record<string, unknown[]> = {};

   for (const table of drawerDatabase.tables) {
      // `meta` is origin-specific; the excluded blob stores regenerate or are not archived (never serialized raw).
      if (table.name === META_TABLE || table.name === KEPT_FILES_TABLE || EXCLUDED_BLOB_TABLES.includes(table.name)) continue;
      const rows = await table.toArray();
      if (table.name === ASSETS_TABLE) {
         indexeddb[table.name] = await Promise.all((rows as AssetRecord[]).map(assetRowToEmbedded));
      } else if (table.name === MAP_ASSETS_TABLE) {
         indexeddb[table.name] = await Promise.all((rows as MapAssetRecord[]).map(mapAssetRowToEmbedded));
      } else {
         indexeddb[table.name] = rows;
      }
   }

   // Last, since what fits depends on the images.
   indexeddb[KEPT_FILES_TABLE] = await buildKeptFileRows(
      sumBase64(indexeddb[ASSETS_TABLE] as EmbeddedBackupAsset[], indexeddb[MAP_ASSETS_TABLE] as EmbeddedBackupAsset[]),
   );

   const localStorageSnapshot: Record<string, string> = {};
   for (const key of BACKUP_LOCAL_STORAGE_KEYS) {
      const value = localStorage.getItem(key);
      if (value !== null) localStorageSnapshot[key] = value;
   }

   return {
      fileType: FULL_BACKUP_FILE_TYPE,
      app: 'campaigns-of-the-mist',
      version: APP_VERSION,
      databaseVersion: drawerDatabase.verno,
      createdAt: new Date().toISOString(),
      indexeddb,
      localStorage: localStorageSnapshot,
   };
}

/** Downloads a backup as `campaigns-of-the-mist-backup-<date>.cotmbak`. Returns the names of the kept files left out. */
export async function exportFullBackup(): Promise<string[]> {
   const backup = await buildFullBackup();
   const date = new Date().toISOString().slice(0, 10);
   const fileName = `campaigns-of-the-mist-backup-${date}.${BACKUP_EXTENSION}`;
   downloadTextFile(fileName, JSON.stringify(backup), 'application/json');
   return namesLeftOutOfBackup(backup.indexeddb[KEPT_FILES_TABLE]);
}

/** A valid backup whose rows come from a newer database than this version has. */
export class NewerBackupError extends Error {
   constructor() {
      super('Backup was made by a newer version of Campaigns of the Mist.');
      this.name = 'NewerBackupError';
   }
}

/**
 * Whether a backup comes from a newer database. Its recorded database version decides; without one, the app
 * version does. A store this version does not have always counts, since restoring would drop its rows.
 */
function isNewerBackup(backup: FullBackupFile): boolean {
   const knownTables = new Set(drawerDatabase.tables.map((table) => table.name));
   if (Object.keys(backup.indexeddb).some((name) => !knownTables.has(name))) return true;
   if (typeof backup.databaseVersion === 'number') return backup.databaseVersion > drawerDatabase.verno;
   return isFromNewerVersion(backup.version);
}

/** Parses backup text, throwing if it is not a valid full-backup envelope or if it comes from a newer database. */
export function parseFullBackup(text: string): FullBackupFile {
   const parsed = JSON.parse(text) as Partial<FullBackupFile>;
   if (parsed.fileType !== FULL_BACKUP_FILE_TYPE || !parsed.indexeddb || !parsed.localStorage) {
      throw new Error('Not a valid Campaigns of the Mist backup file.');
   }
   const backup = parsed as FullBackupFile;
   if (isNewerBackup(backup)) throw new NewerBackupError();
   return backup;
}

/** Resets an oversized node's tileset to `pending` so tiles regenerate from the restored source on first open (tiles never travel). */
function resetMapTilesetStatus(node: MapNode): MapNode {
   return node.tileset ? { ...node, tileset: { ...node.tileset, status: 'pending' } } : node;
}

/**
 * REPLACES all app data with the backup: clears every non-`meta` store but the pdf files, restores each verbatim (ids
 * preserved, so every cross-table reference holds), base64 blob stores last through their re-hash rehydrate
 * path, then rewrites the durable localStorage keys - Dexie first, so boot reads a workspace whose rows
 * already exist. The caller reloads afterwards; live stores are not hot-swapped. Never a delete-and-reopen.
 *
 * Two things are transformed on the way in: map nodes get their tileset reset to `pending` (tiles are derived
 * and regenerate from the restored source), and PDFs whose file is not on this device become placeholders. The
 * base64 stores and the excluded blob stores are skipped by `bulkAdd` - the former restore through their
 * rehydrate path, the latter take nothing from the file, which drops any old backup's corrupt rows.
 */
export async function applyFullBackup(backup: FullBackupFile): Promise<void> {
   const targetTables = nonMetaTables();
   const skipBulkAdd = new Set<string>([...BASE64_BLOB_TABLES, ...EXCLUDED_BLOB_TABLES]);

   // Checked before anything is cleared, and stored along with the items that use them.
   const keptFiles = await readKeptFileRows(backup.indexeddb[KEPT_FILES_TABLE]);

   // Clear everything and restore the plain-JSON stores in one transaction; the image stores restore
   // after (their rehydrate path opens its own write transactions).
   await drawerDatabase.transaction('rw', targetTables, async () => {
      const pdfFilesHere = await listPdfFilesHere();
      for (const table of targetTables) if (table.name !== PDF_ASSETS_TABLE) await table.clear();
      await putKeptFiles(keptFiles);
      for (const table of targetTables) {
         if (skipBulkAdd.has(table.name)) continue;
         const rows = backup.indexeddb[table.name];
         if (!rows || rows.length === 0) continue;
         if (table.name === MAPS_TABLE) await table.bulkAdd((rows as MapNode[]).map(resetMapTilesetStatus));
         else if (table.name === PDF_DOCS_TABLE) await table.bulkAdd((rows as PdfRecord[]).map((row) => restorePdfRow(row, pdfFilesHere)));
         else if (table.name === ITEMS_TABLE) await table.bulkAdd((rows as DrawerItemRecord[]).map((item) => restorePdfItem(item, pdfFilesHere)));
         else await table.bulkAdd(rows);
      }
   });

   const assetRows = (backup.indexeddb[ASSETS_TABLE] ?? []) as EmbeddedBackupAsset[];
   if (assetRows.length > 0) await rehydrateEmbeddedAssets(toEmbeddedAssetMap(assetRows));

   const mapAssetRows = (backup.indexeddb[MAP_ASSETS_TABLE] ?? []) as EmbeddedBackupAsset[];
   if (mapAssetRows.length > 0) await rehydrateEmbeddedMapAssets(toEmbeddedAssetMap(mapAssetRows));

   for (const key of BACKUP_LOCAL_STORAGE_KEYS) localStorage.removeItem(key);
   for (const [key, value] of Object.entries(backup.localStorage)) localStorage.setItem(key, value);
}
