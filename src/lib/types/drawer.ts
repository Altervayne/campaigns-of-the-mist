// -- Type Imports --
import type { Card, Tracker, Character } from './character.ts';
import type { Board, PostItNote, Journal, Note } from './board.ts';
import type { GameSystem, GeneralItemType } from './common.ts';
import type { RollTableContent } from '@/lib/rolltable/types';
import type { PdfDocument } from '@/lib/types/pdf';

// Re-export common types for backward compatibility
export type { GameSystem, GeneralItemType };

/**
 * A `MAP` drawer item's content is a REFERENCE, not a serialized copy: it holds only the id of the map
 * tree's ROOT node. The map aggregate stays the durable normalized source in `db.maps` / `db.mapRegions` /
 * `db.mapPins` (+ tag joins); the map aggregate must NEVER be serialized into this item (the harmonizer and
 * every export path must skip a `MAP` item - a naive copy would emit a dangling pointer).
 */
export interface MapReferenceContent {
   rootMapId: string;
}

/**
 * A `KEPT_FILE` drawer item stands for a file this version cannot open. The file itself, byte for byte, is the
 * `keptFiles` row under `payloadHash`; the row can be missing, for one whose file a backup left out.
 */
export interface KeptFileContent {
   /** The `fileType` the file declares, or `PDF` for a raw pdf. */
   sourceType: string;
   /** The app version that wrote the file, when it says so. */
   sourceVersion: string | null;
   /** SHA-256 of the original bytes, as a hex string. */
   payloadHash: string;
   byteSize: number;
   /** The name the file came with, given back to it on export. */
   fileName: string;
}

// A drawer item wraps one saved aggregate: a card, a tracker, a whole character
// (`FULL_CHARACTER_SHEET`), a whole board (`FULL_BOARD`), a post-it (`POST_IT`), a
// journal (`JOURNAL`), a note (`NOTE`), a roll table (`ROLL_TABLE`), or a PDF (`PDF`) - or, for a `MAP`,
// a REFERENCE to a durable map tree ({@link MapReferenceContent}) rather than a copy. A `KEPT_FILE` points at a
// file this version cannot open ({@link KeptFileContent}).
export type DrawerItemContent = Card | Tracker | Character | Board | PostItNote | Journal | Note | RollTableContent | PdfDocument | MapReferenceContent | KeptFileContent;

export interface DrawerItem {
   id: string;
   game: GameSystem;
   type: GeneralItemType;
   name: string;
   content: DrawerItemContent;
}

export interface Folder {
   id: string;
   name: string;
   items: DrawerItem[];
   folders: Folder[];
}


export interface Drawer {
   version?: string;
   folders: Folder[];
   rootItems: DrawerItem[];
}
