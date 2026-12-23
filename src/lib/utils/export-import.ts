import type { Card, Tracker, Character, LegendsThemeDetails, LegendsHeroDetails } from '@/lib/types/character';
import type { Drawer, DrawerItem, DrawerItemContent, Folder, GameSystem, GeneralItemType } from '../types/drawer';
import type { Board, BoardItemContent, PostItNote, Journal, Note } from '@/lib/types/board';
import type { CustomTheme } from '@/lib/theme/themeTokens';
import { CARD_PALETTE_GAMES } from '@/lib/theme/cardPalettes';
import type { CardPalette } from '@/lib/theme/cardPalettes';
import type { RollTableContent } from '@/lib/rolltable/types';
import type { PdfDocument } from '@/lib/types/pdf';
import type { FullMap } from '@/lib/types/map';
import type { TagDisplayMode, TaggableEntityType } from '@/lib/tags/tagRecords';
import { APP_VERSION } from '../config';
import { assertCompatibleFile } from './importCompatibility';
import { plainText } from './plainText';
import { getAsset, storeAsset } from '@/lib/assets/assetRepository';
import { getMapAsset, storeMapAsset } from '@/lib/maps/mapAssetRepository';
import { getPdfBlob } from '@/lib/pdf/pdfAssetRepository';
import { hashBytes } from '@/lib/assets/processImage';
import type { ProcessedImage } from '@/lib/assets/processImage';
import { collectFromNote } from '@/lib/notes/noteAssets';
import { collectExportedTags } from '@/lib/tags/tagPortability';
import { listActiveTags } from '@/lib/tags/tagRepository';

// `CUSTOM_THEME` is a 2.0-native type (themes live in app settings, not the drawer); it rides the same
// envelope as everything else. A board (`FULL_BOARD`) rides it too. `STENCIL` is a library entry (its mask
// bytes ride the envelope's `assets` map, unlike the pure-JSON theme/palette exports).
export type ExportableItemType = GeneralItemType | 'CUSTOM_THEME' | 'CARD_PALETTE' | 'STENCIL' | 'TAG' | 'TAG_LIBRARY' | 'FULL_MAP';
export type ExportableContent = Card | Tracker | Character | Folder | Drawer | Board | CustomTheme | CardPalette | PostItNote | Journal | Note | RollTableContent | ExportedStencil | ExportedTag | ExportedTagLibrary | FullMap;

/**
 * The content of a stencil-library export: the entry's name plus the hash of its owned mask asset. Unlike a
 * palette (pure config), the mask is binary, so its bytes ride the envelope's `assets` map (keyed by this hash)
 * and rehydrate through `storeAsset` on import. The entry's `id`/order/timestamps are local, so they never travel.
 */
export interface ExportedStencil {
   name: string;
   /** The owned alpha-mask asset's hash; its bytes are embedded in the envelope's `assets` map. */
   maskAssetId: string;
}

/**
 * The content of a tag-library export: the tag's DEFINITION only (never its membership). An icon-only tag is
 * pure config; a tag with an image carries `imageAssetHash` and its bytes ride the envelope's `assets` map,
 * rehydrating through `storeAsset` on import (like a stencil). The tag's id/order/timestamps are local, so they
 * never travel.
 */
export interface ExportedTag {
   name: string;
   /** Lucide icon id shown when the tag has no image. */
   icon: string;
   /** The owned image asset's hash (its bytes ride the envelope's `assets` map), or `null` for an icon-only tag. */
   imageAssetHash: string | null;
   description: string;
   /** Optional accent color (any CSS color string), or `null`. */
   color: string | null;
   /** How the tag renders on an element; a file that predates the field imports as the default. */
   display: TagDisplayMode;
}

/**
 * The content of a whole-library tag export: every ACTIVE tag's DEFINITION (never any membership), each
 * entry the same {@link ExportedTag} shape a single-tag export carries. Image-bearing entries' bytes ride
 * the envelope's `assets` map (keyed by each `imageAssetHash`) and rehydrate through `storeAsset` on import.
 */
export interface ExportedTagLibrary {
   tags: ExportedTag[];
}

/** One asset's bytes carried inside an exported file so the file is self-contained. */
export interface EmbeddedAsset {
   mimeType: string;
   width: number;
   height: number;
   /** The processed webp bytes, base64-encoded. */
   base64: string;
}

/**
 * The full data of every entity the exported content only REFERENCES (not copies), so a reference
 * survives on another machine: the importer recreates the entity locally and rewires the references to
 * it. Typed by entity kind, each map keyed by the source id the references use. Optional and additive -
 * absent when nothing is referenced. 2.0 embeds `characters` (a board's character elements); Portals
 * extend it with boards/notes without reshaping the envelope.
 */
export interface EmbeddedEntities {
   characters?: Record<string, Character>;
   /** Full data of the notes a board's reference tiles point at, keyed by note id, so those live references survive on another machine. */
   notes?: Record<string, Note>;
   /**
    * Byteless stubs of the PDFs a board's portals point at, keyed by pdf id (`assetHash: null`). A PDF's bytes
    * never travel, so the importer materializes each as a placeholder drawer item; the preserved id keeps the
    * portal resolving until a file is supplied.
    */
   pdfs?: Record<string, PdfDocument>;
}

/**
 * The tag membership a shared element carries so it re-applies on import (the tag twin of
 * {@link EmbeddedEntities}): the referenced tag DEFINITIONS keyed by their in-file tag id, plus the
 * membership rows in in-file ids. `assignments[].tagId` references a key of `definitions`; `entityId` is
 * the exported entity's in-file id, re-pointed onto the new local id on import. Any tag image bytes ride
 * the envelope's `assets` map.
 */
export interface ExportedTagChannel {
   definitions: Record<string, ExportedTag>;
   assignments: Array<{ entityType: TaggableEntityType; entityId: string; tagId: string }>;
}

export interface ExportFile {
   fileType: ExportableItemType;
   game: GameSystem;
   version?: string;
   content: ExportableContent;
   /**
    * The bytes of every asset the `content` references, keyed by hash. Optional and
    * additive: files written before this (and any asset-free export) omit it and
    * import exactly as before.
    */
   assets?: Record<string, EmbeddedAsset>;
   /**
    * The full data of every entity the `content` only references (2.0: a board's character elements),
    * so the reference survives the trip. Optional and additive - only a `FULL_BOARD` with character
    * elements carries it; every other export omits it.
    */
   embedded?: EmbeddedEntities;
   /**
    * Bytes of every MAP-store image the content references (node backgrounds + assembly layer sources),
    * keyed by hash. Rehydrated via `storeMapAsset`, NOT `storeAsset` (a different store). Only a `FULL_MAP`
    * carries it; every other export omits it.
    */
   mapAssets?: Record<string, EmbeddedAsset>;
   /**
    * The tag definitions + membership of the exported entities, so a shared element re-applies its tags on
    * import. Optional and additive: a file written before this (or an untagged export) omits it and imports
    * exactly as before.
    */
   tags?: ExportedTagChannel;
};

/**
 * Generates a nicely formatted filename for exported items.
 * Format: [Name]_[GameAbbrev]_[Type]_[Date].cotm
 * Example: "MyHero_LitM_Character_2025-01-15.cotm"
 */
export function generateExportFilename(game: GameSystem, type: ExportableItemType, customHandle?: string): string {
   const date = new Date().toISOString().slice(0, 10);
   let textType: string | undefined = undefined
   let textGame: string | undefined = undefined

   switch(game) {
      case "LEGENDS":
         textGame = "LitM"
         break;

      case "CITY_OF_MIST":
         textGame = "CoM"
         break;

      case "OTHERSCAPE":
         textGame = "OS"
         break;
   }

   switch(type) {
      case "FULL_CHARACTER_SHEET":
         textType = "Character"
         break;

      case "CHARACTER_CARD":
         textType = "Character-Card"
         break;

      case "CHARACTER_THEME":
         textType = "Theme-Card"
         break;

      case "GROUP_THEME":
         textType = "Group-Theme-Card"
         break;

      case "FOLDER":
         textType = "Drawer-Folder"
         break;
      
      case "FULL_DRAWER":
         textType = "Drawer"
         break;

      case "FULL_BOARD":
         textType = "Board"
         break;

      case "STATUS_TRACKER":
         textType = "Status-Tracker"
         break;

      case "STORY_TAG_TRACKER":
         textType = "Story-Tag-Tracker"
         break;

      case "STORY_THEME_TRACKER":
         textType = "Story-Theme-Tracker"
         break;

      case "IMAGE_CARD":
         textType = "Portrait"
         break;

      case "CHALLENGE_CARD":
         textType = "Challenge-Card"
         break;

      case "JOURNAL":
         textType = "Journal"
         break;

      case "NOTE":
         textType = "Note"
         break;

      case "ROLL_TABLE":
         textType = "Roll-Table"
         break;

      case "PDF":
         textType = "PDF"
         break;

      case "CUSTOM_THEME":
         textType = "Theme"
         break;

      case "CARD_PALETTE":
         textType = "Card-Palette"
         break;

      case "STENCIL":
         textType = "Stencil"
         break;

      case "TAG":
         textType = "Tag"
         break;

      case "TAG_LIBRARY":
         textType = "Tag-Library"
         break;

      case "FULL_MAP":
         textType = "Map"
         break;
   }

   const baseName = textGame ? `${textGame}_${textType}` : textType;
   const prefix = customHandle ? `${customHandle}_${baseName}` : baseName;

   return `${prefix}_${date}`;
};

/**
 * Derives the human-readable handle (filename prefix) for an exported item.
 *
 * Theme/fellowship cards use their main tag's name; character cards use the
 * character's name. Everything else (loadout cards, trackers, folders, drawers)
 * uses the supplied fallback - typically the item's display name or title.
 */
export function deriveExportHandle(content: ExportableContent, fallback?: string): string | undefined {
   if ('cardType' in content) {
      const card = content as Card;
      if (card.cardType === 'CHARACTER_THEME' || card.cardType === 'GROUP_THEME') {
         return plainText((card.details as Partial<LegendsThemeDetails> | null)?.mainTag?.name);
      }
      if (card.cardType === 'CHARACTER_CARD') {
         return plainText((card.details as Partial<LegendsHeroDetails> | null)?.characterName);
      }
   }
   return fallback;
}

/**
 * Narrows a drawer item's content to the exportable union, or returns null for a type that has no `.cotm`
 * per-item export. A PDF returns null: it downloads its original raw file through `exportPdfBytes`, never
 * the `.cotm` envelope, so it must not fall through to `exportToFile`.
 */
export function toExportableItemContent(type: GeneralItemType, content: DrawerItemContent): ExportableContent | null {
   // PDF exports its raw file separately; a MAP item is a REFERENCE (`{ rootMapId }`), not a copy, so it has no
   // in-place payload - its `.cotm` export reads the tree from the repositories via `exportMapById`, never this.
   if (type === 'PDF' || type === 'MAP') return null;
   return content as ExportableContent;
}

/**
 * Derives the folder name for a full-drawer import from the picked file's name.
 *
 * Reduces the name to a basename (guarding against any path prefix) and strips a
 * trailing extension (`.cotm`/`.json`, or defensively any `.ext`), then trims.
 * When the cleaned result is empty/unusable, returns `${fallbackName} - ${date}`
 * using the project's `YYYY-MM-DD` date convention (matching
 * `generateExportFilename`). The `fallbackName` is passed in already-localized by
 * the caller, so this helper never calls `t()` - the same pattern as
 * `generateExportFilename` taking a pre-derived handle.
 *
 * @param fileName - The imported file's name (e.g. "MyDrawer.cotm").
 * @param fallbackName - Localized default base name, used when the filename is unusable.
 * @returns The cleaned folder name, or the dated fallback.
 */
export function deriveDrawerFolderName(fileName: string, fallbackName: string): string {
   const baseName = fileName.split(/[/\\]/).pop() ?? '';
   const withoutExtension = baseName.replace(/\.[^.]+$/, '');
   const cleaned = withoutExtension.trim();

   if (cleaned) {
      return cleaned;
   }

   const date = new Date().toISOString().slice(0, 10);
   return `${fallbackName} - ${date}`;
}

// ==================
//  Asset embedding (inline-embed export / import)
// ==================

/*
 * The in-hand-content analogue of `collectReferencedAssetHashes` (which reads the DB):
 * it walks whatever is being exported and returns the asset hashes it references. The
 * per-card/per-character walk mirrors that collector so the two stay consistent.
 */

/** Adds a card's `details.assetId` to `into` when present (a pure presence check, no `cardType` gate). */
function collectFromCard(card: Card, into: Set<string>): void {
   const assetId = (card.details as { assetId?: unknown } | null)?.assetId;
   if (typeof assetId === 'string' && assetId.length > 0) into.add(assetId);
}

/** Walks every card on a character. */
function collectFromCharacter(character: Character, into: Set<string>): void {
   for (const card of character.cards) collectFromCard(card, into);
}

/** A drawer item's content is a character (has `cards`), a note (has `body`), a card (has `details`), or a tracker (none). */
function collectFromItem(item: DrawerItem, into: Set<string>): void {
   const content = item.content;
   if (Array.isArray((content as Character).cards)) {
      collectFromCharacter(content as Character, into);
   } else if (typeof (content as Note).body === 'string') {
      collectFromNote(content as Note, into);
   } else if ('details' in content) {
      collectFromCard(content as Card, into);
   }
}

/** Recurses a folder's items and sub-folders. */
function collectFromFolder(folder: Folder, into: Set<string>): void {
   for (const item of folder.items) collectFromItem(item, into);
   for (const sub of folder.folders) collectFromFolder(sub, into);
}

/**
 * Walks a board aggregate's items: a native image's `assetId`, an embedded card COPY's art, a note COPY's
 * cover + inline body images (self-contained in `content.data`, so they travel with the board file), and a
 * portal's image visual (poster or composed). A note REFERENCE holds no data here; its content is embedded
 * separately and its assets folded in there.
 */
function collectFromBoard(board: Board, into: Set<string>): void {
   for (const item of board.items) {
      const content: BoardItemContent = item.content;
      if (content.kind === 'image') {
         // A stenciled image folds the baked `assetId` and the kept `sourceAssetId`, so a re-mask/reset
         // still has its original after an import round trip. The mask asset is owned by the global stencil
         // LIBRARY (not the image, and not bundled into a board file), so `stencilId` is not folded here;
         // `maskId` is a bundled preset - portable, nothing to export.
         if (content.assetId) into.add(content.assetId);
         if (content.sourceAssetId) into.add(content.sourceAssetId);
      } else if (content.kind === 'card' && content.mode === 'copy' && content.data && typeof content.data === 'object' && 'details' in content.data) {
         collectFromCard(content.data as Card, into);
      } else if (content.kind === 'note' && content.mode === 'copy') {
         collectFromNote(content.data, into);
      } else if (content.kind === 'portal' && content.style.visual?.kind === 'image') {
         into.add(content.style.visual.assetId);
      }
   }
}

/**
 * Collects every asset hash referenced by `content`, whatever it is: a character, a
 * single card, a note (inline images), or a folder/drawer of them. Trackers reference nothing.
 *
 * @param content - The item being exported.
 * @returns The set of referenced asset hashes.
 */
export function collectAssetIdsFromContent(content: ExportableContent): Set<string> {
   const ids = new Set<string>();
   // A custom theme is just token sets - no asset references; bail before the item walks.
   if ('light' in content && 'dark' in content && 'radius' in content) return ids;
   // A stencil references its one owned mask asset, whose bytes ride the envelope.
   if ('maskAssetId' in content) { ids.add((content as ExportedStencil).maskAssetId); return ids; }
   // A tag references its one optional owned image; an icon-only tag references nothing.
   if ('imageAssetHash' in content) { const hash = (content as ExportedTag).imageAssetHash; if (hash) ids.add(hash); return ids; }
   if ('rootItems' in content) {
      // Drawer: root items + every folder subtree.
      for (const item of content.rootItems) collectFromItem(item, ids);
      for (const folder of content.folders) collectFromFolder(folder, ids);
   } else if ('viewport' in content) {
      collectFromBoard(content as Board, ids); // Board (checked before Folder: both have `items`)
   } else if ('items' in content) {
      collectFromFolder(content, ids); // Folder
   } else if (Array.isArray((content as Character).cards)) {
      collectFromCharacter(content as Character, ids);
   } else if (typeof (content as Note).body === 'string') {
      collectFromNote(content as Note, ids); // Note: inline images in the markdown body
   } else if ('details' in content) {
      collectFromCard(content as Card, ids);
   }
   // Trackers hold no asset references.
   return ids;
}

/** Base64-encodes a blob's bytes, chunking the binary string so large images never blow the call stack. */
export async function blobToBase64(blob: Blob): Promise<string> {
   const bytes = new Uint8Array(await blob.arrayBuffer());
   let binary = '';
   const CHUNK = 0x8000;
   for (let offset = 0; offset < bytes.length; offset += CHUNK) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK));
   }
   return btoa(binary);
}

/** Decodes a base64 string to its raw bytes (ArrayBuffer-backed, so it feeds Blob/hashBytes directly). */
export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
   const binary = atob(base64);
   const bytes = new Uint8Array(binary.length);
   for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
   return bytes;
}

/**
 * Builds the `assets` map for an export by reading each referenced asset's bytes and
 * base64-encoding them. Takes the already-collected id set (the caller can union in
 * ids from embedded entities). A referenced asset that is missing from the store (e.g.
 * a dangling reference) is skipped, not fatal. Returns `undefined` when nothing embeds.
 */
export async function buildEmbeddedAssets(ids: Set<string>): Promise<Record<string, EmbeddedAsset> | undefined> {
   if (ids.size === 0) return undefined;

   const assets: Record<string, EmbeddedAsset> = {};
   for (const id of ids) {
      const record = await getAsset(id);
      if (!record) {
         console.warn(`Export: referenced asset ${id} is missing from the store; skipping embed.`);
         continue;
      }
      assets[id] = {
         mimeType: record.mimeType,
         width: record.width,
         height: record.height,
         base64: await blobToBase64(record.blob),
      };
   }
   return Object.keys(assets).length > 0 ? assets : undefined;
}

/**
 * The `mapAssets` twin of {@link buildEmbeddedAssets}: reads each referenced MAP-store image's bytes (node
 * backgrounds + assembly layer sources) and base64-encodes them. A missing hash is skipped, not fatal. Returns
 * `undefined` when nothing embeds. Kept separate because map images live in a different store than shared assets.
 */
export async function buildEmbeddedMapAssets(ids: Set<string>): Promise<Record<string, EmbeddedAsset> | undefined> {
   if (ids.size === 0) return undefined;

   const assets: Record<string, EmbeddedAsset> = {};
   for (const id of ids) {
      const record = await getMapAsset(id);
      if (!record) {
         console.warn(`Export: referenced map asset ${id} is missing from the store; skipping embed.`);
         continue;
      }
      assets[id] = {
         mimeType: record.mime,
         width: record.width,
         height: record.height,
         base64: await blobToBase64(record.blob),
      };
   }
   return Object.keys(assets).length > 0 ? assets : undefined;
}

/**
 * Re-stores every embedded asset so the imported content's references resolve on this
 * machine. Dedup-aware: assets already present collapse (no duplicate rows). The
 * embedded hash is trusted as the key (the content references it); the bytes are
 * re-hashed only to warn on a mismatch. A single bad asset is logged and skipped so
 * it never blocks the rest of the import. Exported so the rehydration can be tested
 * without a DOM `FileReader` (the full `importFromFile` path is browser-verified).
 */
export async function rehydrateEmbeddedAssets(assets: Record<string, EmbeddedAsset>): Promise<void> {
   for (const [hash, embedded] of Object.entries(assets)) {
      try {
         const bytes = base64ToBytes(embedded.base64);
         const blob = new Blob([bytes], { type: embedded.mimeType });
         const actual = await hashBytes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
         if (actual !== hash) {
            console.warn(`Import: embedded asset hash mismatch (key ${hash}, bytes ${actual}); storing under the referenced key.`);
         }
         const processed: ProcessedImage = {
            hash,
            blob,
            mimeType: embedded.mimeType,
            width: embedded.width,
            height: embedded.height,
            byteSize: blob.size,
         };
         await storeAsset(processed);
      } catch (error) {
         console.error(`Import: failed to rehydrate embedded asset ${hash}:`, error);
      }
   }
}

/**
 * The `mapAssets` twin of {@link rehydrateEmbeddedAssets}: re-stores every embedded MAP-store image so an
 * imported map's node/layer references resolve locally, through `storeMapAsset` (a different store than shared
 * assets). Dedup-aware and content-addressed, so re-importing the same map collapses to one row set. Freshly
 * stored rows get `createdAt: now`, so the map-asset GC grace window protects them even before the node rows land.
 */
export async function rehydrateEmbeddedMapAssets(assets: Record<string, EmbeddedAsset>): Promise<void> {
   for (const [hash, embedded] of Object.entries(assets)) {
      try {
         const bytes = base64ToBytes(embedded.base64);
         const blob = new Blob([bytes], { type: embedded.mimeType });
         const actual = await hashBytes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
         if (actual !== hash) {
            console.warn(`Import: embedded map asset hash mismatch (key ${hash}, bytes ${actual}); storing under the referenced key.`);
         }
         await storeMapAsset({ hash, blob, mime: embedded.mimeType, width: embedded.width, height: embedded.height, byteSize: blob.size });
      } catch (error) {
         console.error(`Import: failed to rehydrate embedded map asset ${hash}:`, error);
      }
   }
}

/**
 * Exports an item to a .cotm file and triggers the browser download. Wraps the
 * content in an ExportFile with metadata + version, and embeds the bytes of every
 * asset it references so the file is self-contained across devices. Async because
 * reading the referenced asset blobs is async.
 *
 * `embedded` carries the full data of entities the content only references (a board's
 * character elements); the caller resolves them (kept out of here so this stays
 * generic). Their own assets are unioned into the `assets` build so portraits ride along.
 *
 * `tags` carries the exported entities' tag membership (collected by the caller via `collectExportedTags`)
 * so a shared element re-applies its tags on import; its tag-image hashes fold into the same `assets` map.
 */
export async function exportToFile(
   item: ExportableContent,
   type: ExportableItemType,
   game: GameSystem,
   fileName: string,
   embedded?: EmbeddedEntities,
   tags?: { channel: ExportedTagChannel; imageHashes: Set<string> },
) {
   const exportData: ExportFile = {
      fileType: type,
      game: game,
      version: APP_VERSION,
      content: item,
   };
   if (embedded) exportData.embedded = embedded;
   if (tags) exportData.tags = tags.channel;

   const ids = collectAssetIdsFromContent(item);
   // Fold in the embedded entities' own assets (character portraits, note covers + inline images) so they
   // ride the same `assets` map and resolve on import.
   if (embedded?.characters) {
      for (const character of Object.values(embedded.characters)) collectFromCharacter(character, ids);
   }
   if (embedded?.notes) {
      for (const note of Object.values(embedded.notes)) collectFromNote(note, ids);
   }
   // Fold in any tag image bytes so they embed alongside the content's own assets.
   if (tags) {
      for (const hash of tags.imageHashes) ids.add(hash);
   }
   const assets = await buildEmbeddedAssets(ids);
   if (assets) exportData.assets = assets;

   const jsonString = JSON.stringify(exportData, null, 2);
   triggerBlobDownload(`${fileName}.cotm`, new Blob([jsonString], { type: 'application/json' }));
};

/** Triggers a browser download of a blob: object URL, synthetic click, revoke. */
export function triggerBlobDownload(fileName: string, blob: Blob): void {
   const url = URL.createObjectURL(blob);

   const a = document.createElement('a');
   a.href = url;
   a.download = fileName;
   document.body.appendChild(a);
   a.click();

   document.body.removeChild(a);
   URL.revokeObjectURL(url);
}

/** Triggers a browser download of a raw text file, for non-envelope formats like `.md`. */
export function downloadTextFile(fileName: string, text: string, mimeType = 'text/markdown'): void {
   triggerBlobDownload(fileName, new Blob([text], { type: mimeType }));
};

/**
 * Downloads a PDF drawer item's ORIGINAL raw bytes as `${fileName}.pdf` - the unmodified file from the PDF
 * store, no annotations baked in and no `.cotm` envelope, so any size downloads. Throws when there are no bytes
 * to download - a placeholder (null hash) or a dangling `assetHash` - so the caller can toast the failure.
 */
export async function exportPdfBytes(content: PdfDocument, fileName: string): Promise<void> {
   if (!content.assetHash) throw new Error('PDF has no file to export (placeholder awaiting a file).');
   const blob = await getPdfBlob(content.assetHash);
   if (!blob) throw new Error(`PDF asset ${content.assetHash} is missing from the store.`);
   triggerBlobDownload(`${fileName}.pdf`, blob);
};

/** Reads a picked file's contents as plain text (no parsing), for raw formats like `.md`. */
export function readFileAsText(file: File): Promise<string> {
   return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
         const result = event.target?.result;
         if (typeof result !== 'string') {
            reject(new Error('File could not be read as text.'));
            return;
         }
         resolve(result);
      };
      reader.onerror = (error) => reject(error);
      reader.readAsText(file);
   });
};

/**
 * Quick helper to export a full character sheet.
 * Generates the filename automatically from the character's name and game.
 */
export async function exportCharacterSheet(character: Character) {
   const fileName = generateExportFilename(character.game, 'FULL_CHARACTER_SHEET', character.name);
   await exportToFile(character, 'FULL_CHARACTER_SHEET', character.game, fileName);
};

/**
 * Collects every contained item's wrapper id as a taggable `drawerItem` ref, recursing sub-folders. Only items
 * carry tags (folders do not), so a folder/drawer export walks its tree to gather the refs `collectExportedTags`
 * reads. Accepts either a nested {@link Folder} or a whole {@link Drawer}. MAP items aren't in the export tree
 * (they're references, dropped upstream), so their tags travel via the map export path, not here.
 */
export function collectItemTagRefs(content: Folder | Drawer): Array<{ entityType: TaggableEntityType; entityId: string }> {
   const refs: Array<{ entityType: TaggableEntityType; entityId: string }> = [];
   const walkFolder = (folder: Folder): void => {
      for (const item of folder.items) refs.push({ entityType: 'drawerItem', entityId: item.id });
      for (const sub of folder.folders) walkFolder(sub);
   };
   if ('rootItems' in content) {
      for (const item of content.rootItems) refs.push({ entityType: 'drawerItem', entityId: item.id });
      for (const folder of content.folders) walkFolder(folder);
   } else {
      walkFolder(content);
   }
   return refs;
}

/**
 * Collects the tag channel for a folder/drawer tree (its items' membership + image hashes), swallowing a read
 * hiccup so a tag problem never blocks the file download (a full-drawer backup is user-data safety critical).
 */
async function collectTreeTags(content: Folder | Drawer): Promise<{ channel: ExportedTagChannel; imageHashes: Set<string> } | undefined> {
   try {
      return await collectExportedTags(collectItemTagRefs(content));
   } catch (error) {
      console.error('Export: failed to collect tree tags; exporting without them:', error);
      return undefined;
   }
}

/**
 * Exports the entire drawer - all your characters, folders, and components in one file.
 * Perfect for backups or transferring your whole collection to another device. Carries every item's tag
 * membership so the tags re-apply on import.
 */
export async function exportDrawer(drawer: Drawer) {
   const drawerFileName = generateExportFilename('NEUTRAL', 'FULL_DRAWER', 'Full Drawer');
   await exportToFile(drawer, 'FULL_DRAWER', 'NEUTRAL', drawerFileName, undefined, await collectTreeTags(drawer));
};

/**
 * Exports a reassembled folder subtree to a `.cotm` file, carrying its items' tag membership so the tags
 * re-apply on import. A folder is game-agnostic (NEUTRAL); the filename is derived from the folder's name.
 */
export async function exportFolder(folder: Folder) {
   const fileName = generateExportFilename('NEUTRAL', 'FOLDER', folder.name);
   await exportToFile(folder, 'FOLDER', 'NEUTRAL', fileName, undefined, await collectTreeTags(folder));
};

/**
 * Quick helper to export a single custom theme. Themes are game-agnostic (NEUTRAL) and asset-free, so the
 * file is just the envelope around the theme (its light/dark token sets, radius, and any seedMode/seeds).
 */
export async function exportCustomTheme(theme: CustomTheme) {
   const fileName = generateExportFilename('NEUTRAL', 'CUSTOM_THEME', theme.name);
   await exportToFile(theme, 'CUSTOM_THEME', 'NEUTRAL', fileName);
};

/**
 * Whether a parsed file is a custom-theme export carrying the token sets a theme needs - so a
 * character/board/malformed `.cotm` is rejected before it's added as a theme. (Themes are 2.0-native,
 * so there's no harmonize step; the importer just re-IDs the validated content.)
 */
export function isExportedCustomTheme(file: ExportFile): boolean {
   const content = file.content as Partial<CustomTheme>;
   return file.fileType === 'CUSTOM_THEME'
      && !!content.light && !!content.dark && typeof content.radius === 'string'
      && !!content.paper && typeof content.paper === 'object';
}

/**
 * Exports a single card palette to a .cotm file. A palette is game-specific and asset-free, so the file is
 * just the envelope around the palette (its game, name, and per-card-type token sets); the palette's own game
 * fills the envelope's game slot so it routes back to that game's list on import.
 */
export async function exportCardPalette(palette: CardPalette) {
   const fileName = generateExportFilename(palette.game, 'CARD_PALETTE', palette.name);
   await exportToFile(palette, 'CARD_PALETTE', palette.game, fileName);
};

/**
 * Whether a parsed file is a card-palette export carrying the fields a palette needs - so a
 * character/theme/malformed `.cotm` is rejected before it's added. The importer re-IDs the validated content
 * and normalizes each card-type set, so only the shape is checked here.
 */
export function isExportedCardPalette(file: ExportFile): boolean {
   const content = file.content as Partial<CardPalette>;
   return file.fileType === 'CARD_PALETTE'
      && !!content.game && CARD_PALETTE_GAMES.includes(content.game)
      && typeof content.name === 'string'
      && !!content.cardTypes && typeof content.cardTypes === 'object';
}

/**
 * Exports a single stencil to a .cotm file. A stencil is game-agnostic (NEUTRAL) but NOT asset-free: its mask
 * is binary, so the envelope embeds the mask asset's bytes (like a board embeds its images). On import the bytes
 * rehydrate through `storeAsset` (dedup-aware) and a fresh library entry keeps them.
 */
export async function exportStencil(name: string, maskAssetId: string) {
   const content: ExportedStencil = { name, maskAssetId };
   const fileName = generateExportFilename('NEUTRAL', 'STENCIL', name);
   await exportToFile(content, 'STENCIL', 'NEUTRAL', fileName);
};

/**
 * Whether a parsed file is a stencil export carrying its name and an embedded mask asset - so a
 * palette/theme/malformed `.cotm` is rejected before it's added. The mask's bytes must be present in the
 * `assets` map under the referenced hash (the import re-stores them and mints the keeping entry).
 */
export function isExportedStencil(file: ExportFile): boolean {
   const content = file.content as Partial<ExportedStencil>;
   return file.fileType === 'STENCIL'
      && typeof content.name === 'string'
      && typeof content.maskAssetId === 'string' && content.maskAssetId.length > 0
      && !!file.assets && !!file.assets[content.maskAssetId];
}

/**
 * Exports a single tag DEFINITION to a .cotm file (never its membership). A tag is game-agnostic (NEUTRAL); an
 * icon-only tag is pure config, while a tag with an image embeds that asset's bytes so the file is self-contained.
 * On import the bytes rehydrate through `storeAsset` (dedup-aware) and a fresh library entry keeps them.
 */
export async function exportTag(tag: ExportedTag) {
   const fileName = generateExportFilename('NEUTRAL', 'TAG', tag.name);
   await exportToFile(tag, 'TAG', 'NEUTRAL', fileName);
};

/**
 * Whether a parsed file is a tag export carrying the definition fields a tag needs - so a
 * stencil/theme/malformed `.cotm` is rejected before it's added. When it carries an image, the image's bytes
 * must be present in the `assets` map under the referenced hash (the import re-stores them and mints the entry).
 */
export function isExportedTag(file: ExportFile): boolean {
   const content = file.content as Partial<ExportedTag>;
   if (file.fileType !== 'TAG') return false;
   if (typeof content.name !== 'string' || typeof content.icon !== 'string') return false;
   if (typeof content.description !== 'string') return false;
   // `display` is optional: a file predating the field imports as the default; a present one must be valid.
   if (content.display !== undefined && !['icon', 'full', 'label'].includes(content.display)) return false;
   const hash = content.imageAssetHash;
   if (hash === undefined) return false;
   // An image-bearing tag must ship its bytes; an icon-only tag (null hash) has nothing to check.
   if (hash !== null && !(file.assets && file.assets[hash])) return false;
   return true;
}

/**
 * Exports the whole ACTIVE tag library to one .cotm file (definitions only, never membership). Reads every
 * active tag, maps each to its portable definition, and embeds any image bytes so the file is self-contained
 * on another machine. A library is game-agnostic (NEUTRAL). Builds the envelope directly (like a map export),
 * since the content is a flat `{ tags }` list rather than a single asset-referencing item.
 */
export async function exportTagLibrary(): Promise<void> {
   const content: ExportedTagLibrary = {
      tags: (await listActiveTags()).map((tag) => ({
         name: tag.name,
         icon: tag.icon,
         imageAssetHash: tag.imageAssetHash,
         description: tag.description,
         color: tag.color,
         display: tag.display,
      })),
   };

   const envelope: ExportFile = {
      fileType: 'TAG_LIBRARY',
      game: 'NEUTRAL',
      version: APP_VERSION,
      content,
   };

   // Fold every image-bearing entry's hash into one asset set so all tag images ride the envelope.
   const ids = new Set<string>();
   for (const tag of content.tags) if (tag.imageAssetHash) ids.add(tag.imageAssetHash);
   const assets = await buildEmbeddedAssets(ids);
   if (assets) envelope.assets = assets;

   const fileName = `${generateExportFilename('NEUTRAL', 'TAG_LIBRARY', 'Tag Library')}.cotm`;
   triggerBlobDownload(fileName, new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' }));
}

/**
 * Whether a parsed file is a tag-library export: the `TAG_LIBRARY` type over a `content.tags` array whose every
 * entry carries a tag definition (mirroring {@link isExportedTag} per entry - name + icon, and any image's bytes
 * present in the `assets` map). An empty library is valid. The import resolves each entry resiliently, but this
 * gate rejects a non-library/malformed `.cotm` before the bulk import runs.
 */
export function isExportedTagLibrary(file: ExportFile): boolean {
   if (file.fileType !== 'TAG_LIBRARY') return false;
   const content = file.content as Partial<ExportedTagLibrary>;
   if (!Array.isArray(content.tags)) return false;
   return content.tags.every((tag) => {
      if (!tag || typeof tag.name !== 'string' || typeof tag.icon !== 'string') return false;
      const hash = tag.imageAssetHash;
      if (hash === undefined) return false;
      // An image-bearing entry must ship its bytes; an icon-only entry (null hash) has nothing to check.
      if (hash !== null && !(file.assets && file.assets[hash])) return false;
      return true;
   });
}

/**
 * Imports a .cotm file and parses it into an ExportFile structure.
 * Returns a promise that resolves with the parsed data, or rejects if the file is invalid.
 * Validates the file format to make sure it's actually a CotM export, and rejects with an
 * `IncompatibleFileError` when it holds a type this version does not know or comes from a newer one.
 *
 * Side effect: any embedded `assets` are re-stored (dedup-aware) BEFORE the promise
 * resolves, so every import path resolves its asset references locally. An asset-free
 * (or pre-embedding) file skips this and behaves exactly as before.
 */
export function importFromFile(file: File): Promise<ExportFile> {
   return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = async (event) => {
         try {
            const result = event.target?.result;
            if (typeof result !== 'string') {
               throw new Error('File could not be read as text.');
            }

            const parsedData = JSON.parse(result);

            if (!parsedData.fileType || !parsedData.content) {
               throw new Error('Invalid file format: Missing required properties.');
            }

            // Checked before the embedded assets are stored, so a refused file writes nothing.
            assertCompatibleFile(parsedData);

            const file = parsedData as ExportFile;
            if (file.assets) await rehydrateEmbeddedAssets(file.assets);
            if (file.mapAssets) await rehydrateEmbeddedMapAssets(file.mapAssets);

            resolve(file);
         } catch (error) {
            reject(error);
         }
      };

      reader.onerror = (error) => {
         reject(error);
      };

      reader.readAsText(file);
   });
};