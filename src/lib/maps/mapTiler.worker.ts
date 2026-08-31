/// <reference lib="webworker" />

// -- Type Imports --
import type { MapDims } from '@/lib/types/map';

/*
 * The map tiler: a module Web Worker that turns an oversized source image into a small overview texture
 * plus full-res tiles, off the main thread on OffscreenCanvas. Two rules make it memory-safe on huge
 * sources:
 *   - crop-decode, never full-res decode: `createImageBitmap(blob, sx, sy, sw, sh)` decodes only a band
 *     of the source, so peak memory is one band, not the whole ~gigapixel bitmap.
 *   - band, don't per-tile-decode: each full-width band is decoded ONCE and sliced into tiles on a canvas
 *     (per-tile re-decode was the pathological cost).
 * The worker emits pixels only; the main thread owns every Dexie write. The overview is emitted first so
 * the map becomes viewable before the (slower) full-res tiles finish. All geometry arrives in the job
 * message, so the worker imports no DOM-coupled modules.
 */

interface GenerateMessage {
   type: 'generate';
   runId: number;
   blob: Blob;
   dims: MapDims;
   tileSize: number;
   cols: number;
   rows: number;
   overview: MapDims;
}

type IncomingMessage = GenerateMessage | { type: 'cancel' };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

// A fresh worker is spun up per job, but honour an explicit cancel too (a supersede that reuses it).
let cancelled = false;

ctx.onmessage = (event: MessageEvent<IncomingMessage>) => {
   const message = event.data;
   if (message.type === 'cancel') {
      cancelled = true;
      return;
   }
   if (message.type === 'generate') void run(message);
};

async function run(job: GenerateMessage): Promise<void> {
   try {
      await generateOverview(job);
      if (cancelled) return;
      await generateTiles(job);
      if (!cancelled) ctx.postMessage({ type: 'done', runId: job.runId });
   } catch (error) {
      if (!cancelled) {
         ctx.postMessage({ type: 'error', runId: job.runId, message: error instanceof Error ? error.message : String(error) });
      }
   }
}

/** Band-decode the whole source downscaled into the overview canvas, then emit it as one webp texture. */
async function generateOverview(job: GenerateMessage): Promise<void> {
   const { blob, dims, overview } = job;
   const canvas = new OffscreenCanvas(overview.width, overview.height);
   const g = canvas.getContext('2d');
   if (!g) throw new Error('OffscreenCanvas 2D context unavailable');

   const scale = overview.width / dims.width;
   const BAND = 2048;
   let destY = 0;
   for (let sourceY = 0; sourceY < dims.height; sourceY += BAND) {
      if (cancelled) return;
      const sourceH = Math.min(BAND, dims.height - sourceY);
      const destH = Math.max(1, Math.round(sourceH * scale));
      // Crop-decode this band straight to overview scale: one small bitmap, never the full image.
      const band = await createImageBitmap(blob, 0, sourceY, dims.width, sourceH, {
         resizeWidth: overview.width,
         resizeHeight: destH,
         resizeQuality: 'medium',
      });
      g.drawImage(band, 0, destY);
      band.close();
      destY += destH;
   }

   if (cancelled) return;
   const out = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
   ctx.postMessage({ type: 'overview', runId: job.runId, blob: out });
}

/** Decode each full-width band once at full resolution and slice it into tiles, emitting each as webp. */
async function generateTiles(job: GenerateMessage): Promise<void> {
   const { blob, dims, tileSize, cols, rows } = job;
   const total = cols * rows;
   let done = 0;
   ctx.postMessage({ type: 'progress', runId: job.runId, done, total });

   for (let row = 0; row < rows; row++) {
      if (cancelled) return;
      const bandY = row * tileSize;
      const bandH = Math.min(tileSize, dims.height - bandY);
      const band = await createImageBitmap(blob, 0, bandY, dims.width, bandH);

      for (let col = 0; col < cols; col++) {
         if (cancelled) {
            band.close();
            return;
         }
         const tileX = col * tileSize;
         const tileW = Math.min(tileSize, dims.width - tileX);
         const canvas = new OffscreenCanvas(tileW, bandH);
         const g = canvas.getContext('2d');
         if (!g) throw new Error('OffscreenCanvas 2D context unavailable');
         // Shift the band left by the tile's x so its column lands at the canvas origin; the rest clips.
         g.drawImage(band, -tileX, 0);
         const tile = await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 });
         ctx.postMessage({ type: 'tile', runId: job.runId, col, row, blob: tile });
         done++;
         ctx.postMessage({ type: 'progress', runId: job.runId, done, total });
      }
      band.close();
   }
}
