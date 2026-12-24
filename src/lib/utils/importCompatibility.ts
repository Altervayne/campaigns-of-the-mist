// -- Library Imports --
import { major, minor, valid } from 'semver';

// -- Utils Imports --
import { APP_VERSION } from '@/lib/config';

// -- Type Imports --
import type { ExportableItemType } from '@/lib/utils/export-import';
import type { GeneralItemType } from '@/lib/types/drawer';

/*
 * Decides whether this version can read an imported file. A type it does not know, or a file stamped by a
 * newer version, is refused whole, so nothing is filed that the app cannot open. The Drawer keeps
 * such a file as is instead, which the error says along with the reason.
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
   KEPT_FILE: true,
};

/** Whether this version knows a drawer item of `type`. A row written by a later one may carry another. */
export function isDrawerItemType(type: string): boolean {
   return Object.hasOwn(DRAWER_ITEM_TYPES, type);
}

/** What app settings import from their own managers. The Drawer never takes these, whatever their version. */
const SETTINGS_FILE_TYPES: Record<Exclude<ExportableItemType, GeneralItemType | 'FULL_MAP'>, true> = {
   CUSTOM_THEME: true,
   CARD_PALETTE: true,
   STENCIL: true,
   TAG: true,
   TAG_LIBRARY: true,
};

/** Every `fileType` an export envelope can carry. */
const FILE_TYPES: Record<ExportableItemType, true> = {
   ...DRAWER_ITEM_TYPES,
   ...SETTINGS_FILE_TYPES,
   FULL_MAP: true,
};

/** Why a file this version cannot read was refused. */
export type IncompatibleFileReason = 'unknown-type' | 'newer-version';

/** What the Drawer notes about a file it keeps as is. */
export interface KeptSource {
   sourceType: string;
   sourceVersion: string | null;
}

export class IncompatibleFileError extends Error {
   readonly reason: IncompatibleFileReason;
   /** Set when the Drawer would keep the file as is. */
   readonly keptSource: KeptSource | null;
   constructor(reason: IncompatibleFileReason, keptSource: KeptSource | null = null) {
      super(`File cannot be read by this version: ${reason}`);
      this.name = 'IncompatibleFileError';
      this.reason = reason;
      this.keptSource = keptSource;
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

interface Envelope {
   fileType: unknown;
   version?: unknown;
   content?: unknown;
}

/** The error for an envelope this version cannot open. App settings files and what is no real envelope are not kept. */
function incompatible(reason: IncompatibleFileReason, { fileType, version }: Envelope): IncompatibleFileError {
   const isKept = typeof fileType === 'string' && fileType !== '' && !Object.hasOwn(SETTINGS_FILE_TYPES, fileType);
   return new IncompatibleFileError(reason, isKept ? { sourceType: fileType, sourceVersion: typeof version === 'string' ? version : null } : null);
}

/**
 * Why this version cannot open an export, by its type and version alone, or null when it can. `hasMaps` is
 * whether this build reads map files.
 */
export function unreadableEnvelope(envelope: Envelope, hasMaps: boolean): IncompatibleFileError | null {
   const { fileType, version } = envelope;
   if (isFromNewerVersion(version)) return incompatible('newer-version', envelope);
   const isKnown = typeof fileType === 'string' && Object.hasOwn(FILE_TYPES, fileType) && (hasMaps || fileType !== 'FULL_MAP');
   return isKnown ? null : incompatible('unknown-type', envelope);
}

/** Throws {@link IncompatibleFileError} when this version cannot read the parsed export. */
export function assertCompatibleFile(file: Envelope, hasMaps = true): void {
   const unreadable = unreadableEnvelope(file, hasMaps);
   if (unreadable) throw unreadable;

   const isContainer = file.fileType === 'FULL_DRAWER' || file.fileType === 'FOLDER';
   if (isContainer && containsUnknownItemType(file.content)) throw incompatible('unknown-type', file);
}

/** The message key for a failed import: the reason when the file was refused, `fallback` otherwise. */
export function importErrorKey(error: unknown, fallback = 'Notifications.general.importFailed'): string {
   if (!(error instanceof IncompatibleFileError)) return fallback;
   if (error.keptSource) return 'Notifications.general.importFailedKeepInDrawer';
   return error.reason === 'newer-version'
      ? 'Notifications.general.importFailedNewerVersion'
      : 'Notifications.general.importFailedUnknownType';
}
