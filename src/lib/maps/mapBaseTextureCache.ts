// -- Map Tiling Imports --
import { overviewKey } from '@/lib/maps/mapTiling';

/*
 * A 1-entry memo of the last decoded base texture, so a node swap can freeze the OUTGOING level synchronously
 * (no async Dexie re-fetch, and no re-decode, that would flash a blank frame mid-dissolve). It holds the base
 * blob (to mint an object-URL) and, once decoded, the base ImageBitmap (already-decoded pixels the cover paints
 * into a canvas in-frame). The render hook remembers each as it resolves; the store reads them at nav time.
 * Keyed by the resolved texture key: the overview key for a tiled node, else the image hash. The slot self-
 * bounds: remembering a different texture closes the prior bitmap, so at most one decoded bitmap is ever held.
 */

let entry: { key: string; blob: Blob; bitmap: ImageBitmap | null } | null = null;

const textureKey = (hash: string, tiled: boolean): string => (tiled ? overviewKey(hash) : hash);

/** Remembers the base blob for `hash` (the overview blob when `tiled`). A new texture closes the prior bitmap. */
export function rememberBaseBlob(hash: string, tiled: boolean, blob: Blob): void {
   const key = textureKey(hash, tiled);
   if (entry && entry.key === key) { entry.blob = blob; return; } // same texture; keep the decoded bitmap
   entry?.bitmap?.close();
   entry = { key, blob, bitmap: null };
}

/** Attaches the decoded bitmap to the slot if it is still the one on hand; a stale bitmap is closed, not stored. */
export function rememberBaseBitmap(hash: string, tiled: boolean, bitmap: ImageBitmap): void {
   const key = textureKey(hash, tiled);
   if (!entry || entry.key !== key) { bitmap.close(); return; } // slot moved on; drop the stale bitmap
   if (entry.bitmap && entry.bitmap !== bitmap) entry.bitmap.close();
   entry.bitmap = bitmap;
}

/** The remembered blob for `hash`/`tiled` if it is the one on hand, else `null`. */
export function getCachedBaseBlob(hash: string, tiled: boolean): Blob | null {
   const key = textureKey(hash, tiled);
   return entry && entry.key === key ? entry.blob : null;
}

/** The remembered decoded bitmap for `hash`/`tiled` if it is the one on hand and decoded, else `null`. */
export function getCachedBaseBitmap(hash: string, tiled: boolean): ImageBitmap | null {
   const key = textureKey(hash, tiled);
   return entry && entry.key === key ? entry.bitmap : null;
}

/** Closes any held bitmap and drops the slot. */
export function releaseBaseTextureCache(): void {
   entry?.bitmap?.close();
   entry = null;
}
