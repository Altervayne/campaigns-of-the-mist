// -- Local Imports --
import { listStencils } from '@/lib/assets/stencilRepository';
import { listAllPins, listAllRegions } from '@/lib/maps/listAllPlaces';
import { readStoredReferences } from '@/lib/storedContent/readStoredReferences';
import { listAllTags } from '@/lib/tags/tagRepository';

// -- Type Imports --
import type { StencilRecord } from '@/lib/assets/stencilRecords';
import type { StoredReferences } from '@/lib/storedContent/classifyStoredContent';
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * The "mark" side of asset garbage collection: returns the set of referenced hashes. What the user made is read
 * by `readStoredReferences`; the libraries and the places on maps that own an image are added here. Sources its
 * data through the repositories (never raw `db`). It reads the map tables in every build: a build without maps
 * still holds their covers.
 */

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
 * Collects every asset hash currently referenced anywhere in stored data: the pictures of cards, notes, boards
 * and pdf covers, every stencil library entry's owned mask asset, every tag's owned image (soft-deleted tags
 * included, so a restore stays whole), and the covers of map places.
 *
 * @param stored - What the stored content references. A sweep passes the one it checked for a hold.
 * @returns The set of referenced hashes. Anything in the asset store NOT in this
 *   set is an orphan candidate for the sweep (subject to the grace window).
 */
export async function collectReferencedAssetHashes(stored?: StoredReferences): Promise<Set<string>> {
   const [{ images, anyStore }, stencils, tags, regions, pins] = await Promise.all([
      stored ?? readStoredReferences(),
      listStencils(),
      listAllTags(),
      listAllRegions(),
      listAllPins(),
   ]);
   const referenced = new Set([...images, ...anyStore]);

   for (const stencil of stencils) collectFromStencil(stencil, referenced);
   for (const tag of tags) collectFromTag(tag, referenced);
   // Map places (regions + POIs) can carry a cover image; keep it while the place references it.
   for (const region of regions) if (region.coverAssetHash) referenced.add(region.coverAssetHash);
   for (const pin of pins) if (pin.kind === 'poi' && pin.coverAssetHash) referenced.add(pin.coverAssetHash);

   return referenced;
}
