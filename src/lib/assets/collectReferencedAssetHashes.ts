// -- Local Imports --
import { listCharacters } from '@/lib/character/characterRepository';
import { listAllItemContents } from '@/lib/drawer/drawerRepository';
import { listAllBoardItems } from '@/lib/board/boardRepository';
import { listAllNotes } from '@/lib/notes/noteRepository';
import { listStencils } from '@/lib/assets/stencilRepository';
import { listAllPdfs } from '@/lib/pdf/listAllPdfs';
import { isPdfContent } from '@/lib/pdf/isPdfContent';
import { collectFromNote } from '@/lib/notes/noteAssets';
import { listAllTags } from '@/lib/tags/tagRepository';
import { listAllPins, listAllRegions } from '@/lib/maps/listAllPlaces';

// -- Type Imports --
import type { Card, Character } from '@/lib/types/character';
import type { DrawerItemContent } from '@/lib/types/drawer';
import type { Board, BoardItemContent, Note } from '@/lib/types/board';
import type { BoardItemRecord } from '@/lib/board/boardRecords';
import type { StencilRecord } from '@/lib/assets/stencilRecords';
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * The "mark" side of asset garbage collection: walks every place an asset id can
 * appear and returns the set of referenced hashes. Sources its data through the
 * repositories (never raw `db`), so a new reference domain (e.g. the Board) registers
 * its read + extractor here, in one place. It reads the map and pdf tables in every build: a build without
 * one of them still holds its covers.
 *
 * A reference is any card's `details.assetId` that is a non-null string. It is a
 * pure presence check, NOT gated on `cardType`: the `IMAGE_CARD` type does not exist
 * yet, so this matches nothing today, and lights up automatically once cards start
 * carrying an `assetId` - the consumer series needs no change here.
 */

/** Adds a card's `details.assetId` to `into` when present. Forward-compatible: the field need not exist yet. */
function collectFromCard(card: Card, into: Set<string>): void {
   const assetId = (card.details as { assetId?: unknown } | null)?.assetId;
   if (typeof assetId === 'string' && assetId.length > 0) into.add(assetId);
}

/** Walks every card on a character. */
function collectFromCharacter(character: Character, into: Set<string>): void {
   for (const card of character.cards) collectFromCard(card, into);
}

/**
 * A drawer item's content is a character (has `cards`), a board (has `viewport` + `items`),
 * a note (has `body`), a card (has `details`), or a tracker (none of these). A drawer-saved
 * board or note is an inline aggregate - its art is NOT in the normalized item tables - so it
 * is walked here (otherwise a saved-then-closed board/note's images would be reclaimed).
 */
function collectFromItemContent(content: DrawerItemContent, into: Set<string>): void {
   if (Array.isArray((content as Character).cards)) {
      collectFromCharacter(content as Character, into);
   } else if ('viewport' in content && Array.isArray((content as Board).items)) {
      for (const item of (content as Board).items) collectFromBoardItemContent(item.content, into);
   } else if (typeof (content as Note).body === 'string') {
      collectFromNote(content as Note, into);
   } else if ('details' in content) {
      collectFromCard(content as Card, into);
   } else if (isPdfContent(content) && content.coverAssetHash) {
      // A saved PDF's page-1 cover is an image asset; without this its cover is reclaimed after the grace.
      into.add(content.coverAssetHash);
   }
   // Trackers hold no asset references.
}

/**
 * Adds a board item's asset references to `into`: a native `image` item's `assetId`, an embedded `card`
 * COPY's card art (e.g. a dropped IMAGE_CARD), a `note` COPY's cover + inline body images, and a `portal`'s
 * image visual (poster or composed). A copy note is self-contained in `content.data` and is NOT in `db.notes`,
 * so its art is reachable ONLY here - without this branch the sweep would reclaim it; likewise a portal's image
 * lives only on the board item. Trackers carry no assets, and a reference item holds no copy - its source
 * (drawer item / working note) is scanned separately - so neither contributes here.
 */
function collectFromBoardItemContent(content: BoardItemContent, into: Set<string>): void {
   if (content.kind === 'image') {
      // A stenciled image references the baked `assetId` and the kept `sourceAssetId` (the pre-mask
      // original re-mask/reset re-runs on). Both must count, or masking would strand the original. The
      // mask asset itself is owned by the stencil LIBRARY (counted via `collectFromStencil`), not the
      // image, so `stencilId` is a soft reference and contributes nothing here.
      if (content.assetId) into.add(content.assetId);
      if (content.sourceAssetId) into.add(content.sourceAssetId);
      return;
   }
   if (content.kind === 'card' && content.mode === 'copy' && content.data && typeof content.data === 'object' && 'details' in content.data) {
      collectFromCard(content.data as Card, into);
   }
   if (content.kind === 'note' && content.mode === 'copy') {
      collectFromNote(content.data, into);
   }
   if (content.kind === 'portal' && content.style.visual?.kind === 'image') {
      into.add(content.style.visual.assetId);
   }
}

function collectFromBoardItem(item: BoardItemRecord, into: Set<string>): void {
   collectFromBoardItemContent(item.content, into);
}

/**
 * Adds a library stencil's owned `maskAssetId`. The library entry is the SOLE keeper of its mask asset:
 * an image only soft-references a stencil (by `stencilId`) and never counts the mask, so without this
 * root a mask no board item bakes from would be swept the moment nothing else held it.
 */
function collectFromStencil(stencil: StencilRecord, into: Set<string>): void {
   if (stencil.maskAssetId) into.add(stencil.maskAssetId);
}

/**
 * Adds a tag's owned `imageAssetHash`. Soft-deleted tags count too: a soft-delete is reversible, so
 * its image must survive to make the tag whole again on restore. A purge is the only path that frees it.
 */
function collectFromTag(tag: TagRecord, into: Set<string>): void {
   if (tag.imageAssetHash) into.add(tag.imageAssetHash);
}

/**
 * Collects every asset hash currently referenced anywhere in stored data: every
 * character's cards, every drawer item whose content is a card / character / note / PDF cover, every
 * board's image items, every WORKING note's inline images (the `notes` table - an open
 * note's images aren't in the drawer until it is saved), every WORKING pdf's cover (an open pdf's
 * cover isn't on the drawer copy until it is saved), every stencil library entry's owned mask asset,
 * and every tag's owned image (soft-deleted tags included, so a restore stays whole).
 *
 * @returns The set of referenced hashes. Anything in the asset store NOT in this
 *   set is an orphan candidate for the sweep (subject to the grace window).
 */
export async function collectReferencedAssetHashes(): Promise<Set<string>> {
   const referenced = new Set<string>();

   const [characterRecords, itemContents, boardItems, notes, stencils, workingPdfs, tags, regions, pins] = await Promise.all([
      listCharacters(),
      listAllItemContents(),
      listAllBoardItems(),
      listAllNotes(),
      listStencils(),
      listAllPdfs(),
      listAllTags(),
      listAllRegions(),
      listAllPins(),
   ]);

   for (const record of characterRecords) collectFromCharacter(record.character, referenced);
   for (const content of itemContents) collectFromItemContent(content, referenced);
   for (const item of boardItems) collectFromBoardItem(item, referenced);
   for (const note of notes) collectFromNote(note, referenced);
   for (const stencil of stencils) collectFromStencil(stencil, referenced);
   for (const tag of tags) collectFromTag(tag, referenced);
   // A working pdf's cover isn't reachable through the drawer item until saved, so walk the `pdfDocs` rows.
   for (const pdf of workingPdfs) if (pdf.coverAssetHash) referenced.add(pdf.coverAssetHash);
   // Map places (regions + POIs) can carry a cover image; keep it while the place references it.
   for (const region of regions) if (region.coverAssetHash) referenced.add(region.coverAssetHash);
   for (const pin of pins) if (pin.kind === 'poi' && pin.coverAssetHash) referenced.add(pin.coverAssetHash);

   return referenced;
}
