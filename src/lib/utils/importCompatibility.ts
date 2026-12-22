// -- Library Imports --
import { major, minor, valid } from 'semver';

// -- Utils Imports --
import { APP_VERSION } from '@/lib/config';

// -- Type Imports --
import type { ExportableItemType } from '@/lib/utils/export-import';
import type { GeneralItemType } from '@/lib/types/drawer';

/*
 * Decides whether this version can read an imported file. A type it does not know, or a file stamped by a
 * newer version, is refused whole, so nothing is filed that the app cannot open.
 */

/** Every type a drawer item can carry. A record, so a new type fails to compile until it is listed. */
const DRAWER_ITEM_TYPES: Record<GeneralItemType, true> = {
   FULL_DRAWER: true,
   FOLDER: true,
   CHARACTER_CARD: true,
   CHARACTER_THEME: true,
   GROUP_THEME: true,
   LOADOUT_THEME: true,
   IMAGE_CARD: true,
   CHALLENGE_CARD: true,
   STATUS_TRACKER: true,
   STORY_TAG_TRACKER: true,
   STORY_THEME_TRACKER: true,
   POST_IT: true,
   JOURNAL: true,
   NOTE: true,
   ROLL_TABLE: true,
   PDF: true,
   FULL_CHARACTER_SHEET: true,
   FULL_BOARD: true,
   MAP: true,
};

/** Every `fileType` an export envelope can carry. */
const FILE_TYPES: Record<ExportableItemType, true> = {
   ...DRAWER_ITEM_TYPES,
   CUSTOM_THEME: true,
   CARD_PALETTE: true,
   STENCIL: true,
   TAG: true,
   TAG_LIBRARY: true,
   FULL_MAP: true,
};

/** Why a file this version cannot read was refused. */
export type IncompatibleFileReason = 'unknown-type' | 'newer-version';

export class IncompatibleFileError extends Error {
   readonly reason: IncompatibleFileReason;
   constructor(reason: IncompatibleFileReason) {
      super(`File cannot be read by this version: ${reason}`);
      this.name = 'IncompatibleFileError';
      this.reason = reason;
   }
}

/**
 * Whether a file's version stamp is from a later major or minor release than this app. Patch releases share
 * their file format, so they read each other's files. A missing or malformed stamp is not newer.
 */
export function isFromNewerVersion(version: unknown): boolean {
   if (typeof version !== 'string' || valid(version) === null) return false;
   if (major(version) !== major(APP_VERSION)) return major(version) > major(APP_VERSION);
   return minor(version) > minor(APP_VERSION);
}

/** Walks a drawer or folder for an item type this version does not know. An item without a type is let through. */
function containsUnknownItemType(container: unknown): boolean {
   if (!container || typeof container !== 'object') return false;
   const { rootItems, items, folders } = container as Record<string, unknown>;
   const children = [rootItems, items].flatMap((list) => (Array.isArray(list) ? list : []));
   return children.some((item) => typeof item?.type === 'string' && !Object.hasOwn(DRAWER_ITEM_TYPES, item.type))
      || (Array.isArray(folders) && folders.some(containsUnknownItemType));
}

/** Throws {@link IncompatibleFileError} when this version cannot read the parsed export. */
export function assertCompatibleFile(file: { fileType: unknown; version?: unknown; content?: unknown }): void {
   if (isFromNewerVersion(file.version)) throw new IncompatibleFileError('newer-version');

   const { fileType } = file;
   if (typeof fileType !== 'string' || !Object.hasOwn(FILE_TYPES, fileType)) throw new IncompatibleFileError('unknown-type');

   const isContainer = fileType === 'FULL_DRAWER' || fileType === 'FOLDER';
   if (isContainer && containsUnknownItemType(file.content)) throw new IncompatibleFileError('unknown-type');
}

/** The message key for a failed import: the reason when the file was refused, `fallback` otherwise. */
export function importErrorKey(error: unknown, fallback = 'Notifications.general.importFailed'): string {
   if (!(error instanceof IncompatibleFileError)) return fallback;
   return error.reason === 'newer-version'
      ? 'Notifications.general.importFailedNewerVersion'
      : 'Notifications.general.importFailedUnknownType';
}
