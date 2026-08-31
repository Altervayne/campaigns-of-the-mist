/**
 * One row per stored map image in the `mapAssets` store (Dexie `version(10)`).
 *
 * Like PDF and image assets, map images are CONTENT-ADDRESSED: the primary key `hash` is the
 * SHA-256 of the raw image bytes, so importing the same file twice collapses to one row and a
 * store is a dedup-aware no-op when the hash already exists. The `blob` is stored natively
 * (structured-clone). Natural dimensions ride alongside so the render layer can size the texture
 * without re-decoding.
 *
 * There is deliberately NO per-record schema version: a row is an immutable content-addressed blob
 * plus its metadata, so its shape cannot meaningfully migrate - different bytes produce a different
 * hash and a different row.
 */
export interface MapAssetRecord {
   /** Primary key: SHA-256 of the raw image bytes, as a hex string. */
   hash: string;
   /** The raw image bytes, stored natively. */
   blob: Blob;
   /** The image's MIME type (e.g. `image/png`, `image/jpeg`, `image/webp`). */
   mime: string;
   /** Natural width in pixels, measured at import. */
   width: number;
   /** Natural height in pixels, measured at import. */
   height: number;
   /** `blob.size`, denormalized for cheap footprint math without loading the blob. */
   byteSize: number;
   /** Epoch milliseconds the row was first stored; powers the GC grace window. */
   createdAt: number;
}
