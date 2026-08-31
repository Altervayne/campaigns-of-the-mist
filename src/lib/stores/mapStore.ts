// -- Library Imports --
import { create } from 'zustand';

// -- Map Data Layer Imports --
import { getMap, renameMap, setMapImage, setMapTilesetStatus, updateViewport } from '@/lib/maps/mapRepository';
import { getMapBlob } from '@/lib/maps/mapAssetRepository';
import { decodeMapImage } from '@/lib/maps/importMapImage';
import { buildTileset, isOversized } from '@/lib/maps/mapTiling';
import { startTileGeneration, type TileGenerationHandle } from '@/lib/maps/mapTileGeneration';

// -- Type Imports --
import type { MapDims, MapNode, MapTileset } from '@/lib/types/map';
import type { Viewport } from '@/lib/types/board';

/*
 * The React-facing view of the ACTIVE map, fronting the Dexie `mapRepository`. A module-level singleton
 * (per the locked decision - a bespoke store, NOT a specialized board): exactly one map is resident at a
 * time, because only the active map tab's surface is mounted (desktop-only). Switching map tabs re-loads
 * this one store; parking to another tab kind clears it.
 *
 * The TabManager owns the tab lifecycle and drives `point()` on activate/park; the workspace surface reads
 * `map`/`status` and drives image import + viewport saves. Live pan/zoom state lives in the surface's own
 * React state (smooth, per-frame), not here - this store persists only the debounced result. `revision`
 * bumps on every aggregate mutation so a non-hook reader can react without dexie-react-hooks (mirrors
 * `tagsStore`).
 */

/** Trailing-edge viewport persistence, keyed by map id, with an immediate flush for unmount/park. */
const VIEWPORT_SAVE_DEBOUNCE_MS = 300;

export type MapStatus = 'idle' | 'loading' | 'ready';

/** Full-res tile generation progress for the sharpening chip (oversized maps only). */
export interface TilingProgress {
   done: number;
   total: number;
}

export interface MapStoreState {
   /** The active map tab's id, or `null` when no map tab is active. Set synchronously by {@link point}. */
   activeMapId: string | null;
   /** The loaded active map aggregate, or `null` while loading or when no map is active. */
   map: MapNode | null;
   /** Load state of {@link map}: `loading` between an activate and its resolved node, `ready` once loaded. */
   status: MapStatus;
   /** True while an image import is decoding/storing (and, for an oversized image, generating the overview). */
   importing: boolean;
   /** Full-res tile progress while an oversized map's tiles stream in the background, else `null`. */
   tiling: TilingProgress | null;
   /** Bumped by every aggregate WRITE (image, rename), never by a viewport save; lets non-hook readers react. */
   revision: number;
   actions: {
      /**
       * Points the store at map `id` (or clears it with `null`), SYNCHRONOUSLY flipping the active pointer
       * and kicking an async load. Flushes any pending viewport save for the outgoing map first. A no-op when
       * `id` is already the loaded active map.
       */
      point: (id: string | null) => void;
      /** Imports an image onto the active map: decode + store + point the node at it. Shows the importing overlay. */
      setImage: (file: File) => Promise<void>;
      /** Renames the active map. */
      rename: (name: string) => Promise<void>;
      /** Queues a debounced persist of the active map's camera. View state: never bumps `revision`. */
      saveViewport: (mapId: string, viewport: Viewport) => void;
      /** Immediately persists any pending viewport save (called on surface unmount and on park). */
      flushViewport: () => void;
   };
}

export const useMapStore = create<MapStoreState>()((set, get) => {
   // Pending viewport save, held so a park/unmount can flush it before the pointer moves.
   let pendingViewport: { mapId: string; viewport: Viewport } | null = null;
   let viewportTimer: ReturnType<typeof setTimeout> | null = null;

   /** Persists the pending viewport now (best-effort), clearing the pending slot and timer. */
   const flushPendingViewport = (): void => {
      if (viewportTimer) {
         clearTimeout(viewportTimer);
         viewportTimer = null;
      }
      const pending = pendingViewport;
      pendingViewport = null;
      if (pending) {
         void updateViewport(pending.mapId, pending.viewport).catch((error) => {
            console.error('Map viewport save failed:', error);
         });
      }
   };

   /** Advances the write revision so dependent views re-run; called after each aggregate mutation. */
   const bumpRevision = (): void => set((state) => ({ revision: state.revision + 1 }));

   // The in-flight tile generation for the resident oversized map, cancelled on supersede/switch/close.
   let activeTiler: { mapId: string; handle: TileGenerationHandle } | null = null;

   /** Cancels any in-flight tile generation and clears the progress chip. */
   const cancelActiveTiler = (): void => {
      activeTiler?.handle.cancel();
      activeTiler = null;
      if (get().tiling) set({ tiling: null });
   };

   /**
    * Marks the resident map's tileset `status` and mirrors it into the in-memory node, but only while it
    * is still the active map (a switch-away must not resurrect its state).
    */
   const applyTilesetStatus = async (mapId: string, status: MapTileset['status']): Promise<void> => {
      await setMapTilesetStatus(mapId, status);
      if (get().activeMapId !== mapId) return;
      set((state) => (state.map?.tileset ? { map: { ...state.map, tileset: { ...state.map.tileset, status } } } : {}));
   };

   /**
    * Launches tile generation for map `mapId`, wiring the worker's progress/ready/error into the store and
    * recording the handle for cancellation. Returns the handle so the import path can await its overview.
    */
   const launchTiling = (mapId: string, sourceHash: string, blob: Blob, dims: MapDims, tileset: MapTileset): TileGenerationHandle => {
      cancelActiveTiler();
      const handle = startTileGeneration(
         { sourceHash, blob, dims, tileset },
         {
            onProgress: (done, total) => {
               if (get().activeMapId === mapId) set({ tiling: { done, total } });
            },
            onReady: () => {
               void applyTilesetStatus(mapId, 'ready');
               if (get().activeMapId === mapId) set({ tiling: null });
               if (activeTiler?.mapId === mapId) activeTiler = null;
            },
            onError: () => {
               void applyTilesetStatus(mapId, 'error');
               if (get().activeMapId === mapId) set({ tiling: null });
               if (activeTiler?.mapId === mapId) activeTiler = null;
            },
         },
      );
      activeTiler = { mapId, handle };
      return handle;
   };

   /** Resumes an interrupted generation on load (a `pending` tileset with tiles never finished). Best-effort. */
   const resumeTilingIfNeeded = async (node: MapNode): Promise<void> => {
      if (!node.imageAssetHash || !node.dims || node.tileset?.status !== 'pending') return;
      if (activeTiler?.mapId === node.id) return; // already running for this map
      const blob = await getMapBlob(node.imageAssetHash);
      if (!blob || get().activeMapId !== node.id) return;
      launchTiling(node.id, node.imageAssetHash, blob, node.dims, node.tileset);
   };

   /**
    * Loads map `id` into the store. Guards against a superseding switch: if the active pointer moved on
    * while the read was in flight, or the row is gone, it leaves the newer state alone. Resumes an
    * interrupted tile generation for a still-pending oversized map.
    */
   const load = async (id: string): Promise<void> => {
      const node = await getMap(id);
      if (get().activeMapId !== id) return; // a newer point() won; leave its state
      if (!node) {
         set({ map: null, status: 'idle' });
         return;
      }
      set({ map: node, status: 'ready' });
      void resumeTilingIfNeeded(node);
   };

   return {
      activeMapId: null,
      map: null,
      status: 'idle',
      importing: false,
      tiling: null,
      revision: 0,
      actions: {
         point: (id) => {
            const { activeMapId, map } = get();
            if (id === activeMapId && (id === null || map?.id === id)) return; // already resident

            // Leaving this map: persist its camera and stop any tile generation before the pointer moves.
            flushPendingViewport();
            if (activeTiler && activeTiler.mapId !== id) cancelActiveTiler();

            if (id === null) {
               set({ activeMapId: null, map: null, status: 'idle', importing: false });
               return;
            }
            set({ activeMapId: id, map: map?.id === id ? map : null, status: map?.id === id ? 'ready' : 'loading' });
            if (get().map?.id !== id) void load(id);
         },
         setImage: async (file) => {
            const id = get().activeMapId;
            if (!id) return;
            cancelActiveTiler(); // a re-import supersedes any in-flight generation
            set({ importing: true, tiling: null });
            try {
               const decoded = await decodeMapImage(file);
               const oversized = isOversized(decoded.dims);
               const tileset = oversized ? buildTileset(decoded.dims) : null;
               const node = await setMapImage(id, { hash: decoded.hash, blob: decoded.blob, mime: decoded.mime, dims: decoded.dims, tileset });
               // A concurrent switch may have moved the pointer; only adopt if this is still the active map.
               if (node && get().activeMapId === id) set({ map: node, status: 'ready' });
               bumpRevision();
               // Oversized: generate the overview + tiles. Keep the overlay up until the overview lands
               // (the map is then viewable); full-res tiles keep streaming behind the progress chip.
               if (oversized && tileset) {
                  const handle = launchTiling(id, decoded.hash, decoded.blob, decoded.dims, tileset);
                  await handle.overviewReady;
               }
            } finally {
               set({ importing: false });
            }
         },
         rename: async (name) => {
            const id = get().activeMapId;
            if (!id) return;
            await renameMap(id, name);
            if (get().activeMapId === id) set((state) => (state.map ? { map: { ...state.map, name } } : {}));
            bumpRevision();
         },
         saveViewport: (mapId, viewport) => {
            pendingViewport = { mapId, viewport };
            if (viewportTimer) clearTimeout(viewportTimer);
            viewportTimer = setTimeout(flushPendingViewport, VIEWPORT_SAVE_DEBOUNCE_MS);
         },
         flushViewport: () => flushPendingViewport(),
      },
   };
});

/** Selector for the map action bag (stable reference). */
export const useMapActions = () => useMapStore((state) => state.actions);

/** The active map id, reactive - drives the workspace surface switch. */
export const useActiveMapId = (): string | null => useMapStore((state) => state.activeMapId);
