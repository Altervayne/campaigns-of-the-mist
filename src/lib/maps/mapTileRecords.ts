/**
 * One row per generated map tile in the `mapTiles` store (Dexie `version(11)`).
 *
 * Tiles are keyed by the SOURCE image hash (`${sourceHash}/${col}_${row}` for a full-res tile,
 * `${sourceHash}/ov` for the overview), so the whole set for an image shares one namespace: it dedups
 * against identical sources and is garbage-collected by reference to `maps.imageAssetHash`, exactly
 * like `mapAssets`. Re-importing a different image orphans the old source's tiles.
 *
 * There is no per-record schema version: a tile is an immutable derived blob keyed by content, so its
 * shape cannot meaningfully migrate.
 */
export interface MapTileRecord {
   /** Primary key: `${sourceHash}/${col}_${row}` for a tile, `${sourceHash}/ov` for the overview. */
   key: string;
   /** The source image hash this tile derives from; the GC retention root and dedup namespace. */
   sourceHash: string;
   /** The tile bytes, webp-encoded, stored natively. */
   blob: Blob;
   /** `blob.size`, denormalized for cheap footprint math without loading the blob. */
   byteSize: number;
   /** Epoch milliseconds the row was first stored; powers the GC grace window. */
   createdAt: number;
}
