// -- Local Imports --
import { MapTilerClient } from './mapTilerClient';
import { storeMapTile } from './mapTileRepository';
import { overviewKey, tileKey } from './mapTiling';

// -- Type Imports --
import type { MapDims, MapTileset } from '@/lib/types/map';

/*
 * Orchestrates one tile-generation run: drives the worker through {@link MapTilerClient}, writes every
 * emitted blob to `mapTiles` on the main thread (dedup-aware, so a resumed run only fills gaps), and
 * reports lifecycle to the caller. Two guarantees the store relies on:
 *   - `overviewReady` resolves once the overview blob is STORED, so the caller can dismiss the import
 *     overlay the instant the map is viewable.
 *   - `onReady` fires only after EVERY tile write has settled (writes are serialized on a tail promise),
 *     so a map is marked ready only when its tiles are truly on disk.
 * `cancel` stops the worker and neutralizes any late callbacks, so a closed/superseded map writes no
 * stale state.
 */

export interface TileGenerationEvents {
   /** Tiles stored so far / total, for the progress chip. */
   onProgress: (done: number, total: number) => void;
   /** Every tile is stored; the tileset is ready. */
   onReady: () => void;
   /** Generation failed. */
   onError: (message: string) => void;
}

export interface TileGenerationHandle {
   /** Resolves once the overview is stored (the map is viewable), or on cancel/error. */
   overviewReady: Promise<void>;
   /** Stops the run and drops any further callbacks. */
   cancel: () => void;
}

export function startTileGeneration(
   job: { sourceHash: string; blob: Blob; dims: MapDims; tileset: MapTileset },
   events: TileGenerationEvents,
): TileGenerationHandle {
   const { sourceHash, blob, dims, tileset } = job;
   let cancelled = false;
   let resolveOverview: () => void;
   const overviewReady = new Promise<void>((resolve) => { resolveOverview = resolve; });

   // Serializes tile writes so `onReady` can wait for the last one; a rejection never breaks the chain.
   let writeTail: Promise<void> = Promise.resolve();
   const enqueueWrite = (work: () => Promise<void>): Promise<void> => {
      writeTail = writeTail.then(work).catch((error) => {
         console.error('Map tile write failed:', error);
      });
      return writeTail;
   };

   const client = new MapTilerClient({
      onOverview: (overviewBlob) => {
         void enqueueWrite(() => storeMapTile({ key: overviewKey(sourceHash), sourceHash, blob: overviewBlob })).then(() => {
            if (!cancelled) resolveOverview();
         });
      },
      onTile: (col, row, tileBlob) => {
         void enqueueWrite(() => storeMapTile({ key: tileKey(sourceHash, col, row), sourceHash, blob: tileBlob }));
      },
      onProgress: (done, total) => {
         if (!cancelled) events.onProgress(done, total);
      },
      onDone: () => {
         // Wait for every queued write to land before declaring the tileset ready.
         void writeTail.then(() => {
            if (!cancelled) events.onReady();
            client.destroy();
         });
      },
      onError: (message) => {
         if (!cancelled) events.onError(message);
         resolveOverview();
         client.destroy();
      },
   });

   client.generate({ blob, dims, tileSize: tileset.tileSize, cols: tileset.cols, rows: tileset.rows, overview: tileset.overview });

   return {
      overviewReady,
      cancel: () => {
         cancelled = true;
         client.destroy();
         resolveOverview();
      },
   };
}
