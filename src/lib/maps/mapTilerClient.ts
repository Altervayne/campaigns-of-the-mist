// -- Type Imports --
import type { MapDims } from '@/lib/types/map';

/*
 * Main-thread handle to the tiler worker. It owns the `Worker`, forwards a generate job, and routes the
 * worker's messages to callbacks - filtered by a `runId` token so a stale run (superseded or cancelled)
 * can never deliver into the current one. The worker emits blobs; the CALLER owns every Dexie write, so
 * there is exactly one DB connection. `cancel` terminates the worker (guaranteed stop) and spins up a
 * fresh one for the next job; `destroy` tears it down for good.
 */

export interface TilerCallbacks {
   /** The overview texture, emitted first so the map is viewable before full-res tiles finish. */
   onOverview: (blob: Blob) => void;
   /** One full-res tile. */
   onTile: (col: number, row: number, blob: Blob) => void;
   /** Generation progress (tiles stored so far / total). */
   onProgress: (done: number, total: number) => void;
   /** Every tile has been emitted. */
   onDone: () => void;
   /** Generation failed (a source too large to decode, an encode error). */
   onError: (message: string) => void;
}

export interface TilerJob {
   blob: Blob;
   dims: MapDims;
   tileSize: number;
   cols: number;
   rows: number;
   overview: MapDims;
}

export class MapTilerClient {
   private worker: Worker;
   private runId = 0;
   private readonly callbacks: TilerCallbacks;

   constructor(callbacks: TilerCallbacks) {
      this.callbacks = callbacks;
      this.worker = this.spawn();
   }

   private spawn(): Worker {
      const worker = new Worker(new URL('./mapTiler.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent) => this.handle(event.data);
      return worker;
   }

   /** Starts a generation job and returns its run token. */
   generate(job: TilerJob): number {
      const runId = ++this.runId;
      this.worker.postMessage({ type: 'generate', runId, ...job });
      return runId;
   }

   /** Terminates the in-flight run (guaranteed stop) and readies a fresh worker; bumps the token so late messages drop. */
   cancel(): void {
      this.worker.terminate();
      this.runId++;
      this.worker = this.spawn();
   }

   /** Tears the worker down for good. */
   destroy(): void {
      this.worker.terminate();
   }

   private handle(message: { type: string; runId?: number; [key: string]: unknown }): void {
      // Drop anything from a superseded/cancelled run.
      if (message.runId !== this.runId) return;
      switch (message.type) {
         case 'overview':
            this.callbacks.onOverview(message.blob as Blob);
            break;
         case 'tile':
            this.callbacks.onTile(message.col as number, message.row as number, message.blob as Blob);
            break;
         case 'progress':
            this.callbacks.onProgress(message.done as number, message.total as number);
            break;
         case 'done':
            this.callbacks.onDone();
            break;
         case 'error':
            this.callbacks.onError(message.message as string);
            break;
      }
   }
}
