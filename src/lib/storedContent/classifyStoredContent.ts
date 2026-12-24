// -- Local Imports --
import { collectFromNote } from '@/lib/notes/noteAssets';

// -- Type Imports --
import type { BoardItemKind, Note } from '@/lib/types/board';
import type { Tracker } from '@/lib/types/character';
import type { GeneralItemType } from '@/lib/types/common';

/*
 * What stored content references, for every sweep of stored files. Content is read by its declared kind, and a
 * kind this build does not know, or one too damaged to read its references from, is never taken for content that
 * references nothing: it either names its files itself in `assetRefs` or it is listed as unreadable.
 *
 * The two tables hold every kind of the domain types, so a new kind must be given a reader to compile. The pdf
 * and map kinds are read in every build.
 */

/** The files stored content uses, and the pieces of it that cannot say which. */
export interface StoredReferences {
   /** Hashes in the image store. */
   readonly images: Set<string>;
   /** Hashes in the pdf store. */
   readonly pdfFiles: Set<string>;
   /** Hashes in the store of files kept as is. */
   readonly keptFiles: Set<string>;
   /** Hashes named by content this build cannot read. Which store they are in is unknown, so every store keeps them. */
   readonly anyStore: Set<string>;
   /** The unreadable pieces that name no file: what each belongs to, by the path of ids down to it. */
   readonly unreadable: Map<string, string>;
}

/** A piece of stored content: the path of ids down to it, and the name of what the user knows it as part of. */
export interface StoredPiece {
   readonly path: string;
   readonly name: string;
}

export type DrawerContentType = Exclude<GeneralItemType, 'FULL_DRAWER' | 'FOLDER'>;

type Fields = Record<string, unknown>;

/** Adds what `content` references to `into`. False when it is too damaged to tell. */
type Reader = (content: Fields, into: StoredReferences, piece: StoredPiece) => boolean;

export function emptyStoredReferences(): StoredReferences {
   return { images: new Set(), pdfFiles: new Set(), keptFiles: new Set(), anyStore: new Set(), unreadable: new Map() };
}

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Adds an optional hash. False when the field holds something else than a hash or nothing. */
function addHash(value: unknown, into: Set<string>): boolean {
   if (value === undefined || value === null) return true;
   if (typeof value !== 'string') return false;
   if (value) into.add(value);
   return true;
}

/** The files unreadable content says it uses, or null when it does not say. An empty list says none. */
function readAssetRefs(content: unknown): string[] | null {
   const refs = isFields(content) ? content.assetRefs : undefined;
   if (!Array.isArray(refs) || !refs.every((ref) => typeof ref === 'string' && ref.length > 0)) return null;
   return refs;
}

/** Reads one piece, or records it as unreadable when no reader knows it. */
function readPiece(read: Reader | undefined, content: unknown, into: StoredReferences, piece: StoredPiece): void {
   if (read && isFields(content) && read(content, into, piece)) return;
   const refs = readAssetRefs(content);
   if (refs) for (const ref of refs) into.anyStore.add(ref);
   else into.unreadable.set(piece.path, piece.name);
}

/** Reads every entry of a list inside `parent`. An entry without an id goes by its place. */
function readEach(read: Reader, entries: readonly unknown[], into: StoredReferences, parent: StoredPiece): void {
   entries.forEach((entry, index) => {
      const id = isFields(entry) && typeof entry.id === 'string' ? entry.id : index;
      readPiece(read, entry, into, { ...parent, path: `${parent.path}/${id}` });
   });
}

function readerOf(readers: Record<string, Reader>, kind: unknown): Reader | undefined {
   return typeof kind === 'string' && Object.hasOwn(readers, kind) ? readers[kind] : undefined;
}

// ---- Drawer content ----

const TRACKER_TYPES: Record<Tracker['trackerType'], true> = { STATUS: true, STORY_TAG: true, STORY_THEME: true };

/** Any card with details. Its picture is found by presence alone: several types can carry one. */
const readCard: Reader = (content, into) =>
   readerOf(DRAWER_READERS, content.cardType) === readCard && isFields(content.details) && addHash(content.details.assetId, into.images);

/** Trackers use no file. The three drawer types share the check, since an old import filed every tracker as a status. */
const readTracker: Reader = ({ trackerType }) => typeof trackerType === 'string' && Object.hasOwn(TRACKER_TYPES, trackerType);

const readCharacter: Reader = (content, into, piece) => {
   if (!Array.isArray(content.cards)) return false;
   readEach(readCard, content.cards, into, piece);
   // An older sheet lacks some of the tracker lists.
   const lists = isFields(content.trackers) ? Object.values(content.trackers) : [];
   for (const list of lists) if (Array.isArray(list)) readEach(readTracker, list, into, piece);
   return true;
};

/** A board saved in the drawer. Its items are inline, not in the board tables. */
const readBoard: Reader = (content, into, piece) => {
   if (!Array.isArray(content.items)) return false;
   readEach(readBoardItem, content.items, into, piece);
   return true;
};

const readNote: Reader = (content, into) => {
   const { body, cover } = content;
   if (typeof body !== 'string') return false;
   if (cover !== undefined && cover !== null && !(isFields(cover) && typeof cover.hash === 'string')) return false;
   collectFromNote(content as unknown as Note, into.images);
   return true;
};

/** A pdf awaiting its file has a null hash. */
const readPdf: Reader = ({ assetHash, coverAssetHash }, into) =>
   assetHash !== undefined && addHash(assetHash, into.pdfFiles) && addHash(coverAssetHash, into.images);

/** A map item only points at the map tables, which are read on their own. One that lost its pointer holds nothing else. */
const readMap: Reader = (content) => typeof content.rootMapId === 'string' || Object.keys(content).every((key) => key === 'rootMapId');

/** What a kept file itself uses is unknown to this build, but it carries it inside. */
const readKeptFile: Reader = ({ payloadHash }, into) => typeof payloadHash === 'string' && addHash(payloadHash, into.keptFiles);

const readPostIt: Reader = ({ text }) => typeof text === 'string';
const readJournal: Reader = ({ pages }) => Array.isArray(pages);
const readRollTable: Reader = ({ entries }) => Array.isArray(entries);

const DRAWER_READERS: Record<DrawerContentType, Reader> = {
   CHARACTER_CARD: readCard,
   CHARACTER_THEME: readCard,
   GROUP_THEME: readCard,
   LOADOUT_THEME: readCard,
   IMAGE_CARD: readCard,
   CHALLENGE_CARD: readCard,
   STATUS_TRACKER: readTracker,
   STORY_TAG_TRACKER: readTracker,
   STORY_THEME_TRACKER: readTracker,
   POST_IT: readPostIt,
   JOURNAL: readJournal,
   NOTE: readNote,
   ROLL_TABLE: readRollTable,
   PDF: readPdf,
   MAP: readMap,
   FULL_CHARACTER_SHEET: readCharacter,
   FULL_BOARD: readBoard,
   KEPT_FILE: readKeptFile,
};

// ---- Board items ----

/** An item that carries no file, whatever state it is in. */
const usesNoFile: Reader = () => true;

/**
 * An embedded copy, read as what it is a copy of. A reference uses no file of its own: its source is read where
 * it is stored. A copy made once its source was gone holds null.
 */
const embedded = (read: Reader): Reader => (content, into, piece) => {
   if (content.mode === 'reference') return true;
   if (content.mode !== 'copy') return false;
   if (content.data !== null) readPiece(read, content.data, into, piece);
   return true;
};

/** A post-it or a journal, which held its text itself before it became a copy. */
const sheetOfPaper = (read: Reader): Reader => {
   const readCopy = embedded(read);
   return (content, into, piece) => (content.mode === undefined ? read : readCopy)(content, into, piece);
};

/** The baked picture of a masked image, and the original kept to mask it again. Its stencil keeps its own mask. */
const readImage: Reader = ({ assetId, sourceAssetId }, into) =>
   assetId !== undefined && addHash(assetId, into.images) && addHash(sourceAssetId, into.images);

const readPortal: Reader = ({ style }, into) => {
   if (!isFields(style)) return false;
   const { visual } = style;
   if (visual === undefined || visual === null) return true;
   if (!isFields(visual)) return false;
   return visual.kind === 'icon' || (visual.kind === 'image' && typeof visual.assetId === 'string' && addHash(visual.assetId, into.images));
};

/** A threat has no shape in this build, so one that holds anything comes from another. */
const readThreat: Reader = (content) => Object.keys(content).every((key) => key === 'kind');

const BOARD_READERS: Record<BoardItemKind, Reader> = {
   image: readImage,
   'post-it': sheetOfPaper(readPostIt),
   journal: sheetOfPaper(readJournal),
   note: embedded(readNote),
   threat: readThreat,
   card: embedded(readCard),
   tracker: embedded(readTracker),
   connection: usesNoFile,
   pin: usesNoFile,
   'dice-tray': usesNoFile,
   'roll-table': usesNoFile,
   zone: usesNoFile,
   character: usesNoFile,
   portal: readPortal,
   text: usesNoFile,
   drawing: usesNoFile,
};

/** A board item, by the kind of its content. The item repeats that kind, and two that differ are not trusted. */
const readBoardItem: Reader = ({ kind, content }, into, piece) => {
   const contentKind = isFields(content) ? content.kind : undefined;
   const isConsistent = kind === undefined || kind === contentKind;
   readPiece(isConsistent ? readerOf(BOARD_READERS, contentKind) : undefined, content, into, piece);
   return true;
};

/** Reads what a drawer item of `type` holds. */
export function readDrawerContent(type: string, content: unknown, into: StoredReferences, piece: StoredPiece): void {
   readPiece(readerOf(DRAWER_READERS, type), content, into, piece);
}

/** Reads an item of a board, given with its `kind` and `content`. */
export function readStoredBoardItem(item: unknown, into: StoredReferences, piece: StoredPiece): void {
   readPiece(readBoardItem, item, into, piece);
}
