// -- Library Imports --
import { create } from 'zustand';

// -- Map Data Layer Imports --
import { getMap, renameMap, setMapImage, updateViewport } from '@/lib/maps/mapRepository';
import { decodeMapImage } from '@/lib/maps/importMapImage';

// -- Type Imports --
import type { MapNode } from '@/lib/types/map';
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

export interface MapStoreState {
   /** The active map tab's id, or `null` when no map tab is active. Set synchronously by {@link point}. */
   activeMapId: string | null;
   /** The loaded active map aggregate, or `null` while loading or when no map is active. */
   map: MapNode | null;
   /** Load state of {@link map}: `loading` between an activate and its resolved node, `ready` once loaded. */
   status: MapStatus;
   /** True while an image import is decoding/storing, so the surface can show its overlay. */
   importing: boolean;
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

   /**
    * Loads map `id` into the store. Guards against a superseding switch: if the active pointer moved on
    * while the read was in flight, or the row is gone, it leaves the newer state alone.
    */
   const load = async (id: string): Promise<void> => {
      const node = await getMap(id);
      if (get().activeMapId !== id) return; // a newer point() won; leave its state
      if (!node) {
         set({ map: null, status: 'idle' });
         return;
      }
      set({ map: node, status: 'ready' });
   };

   return {
      activeMapId: null,
      map: null,
      status: 'idle',
      importing: false,
      revision: 0,
      actions: {
         point: (id) => {
            const { activeMapId, map } = get();
            if (id === activeMapId && (id === null || map?.id === id)) return; // already resident

            // Persist the outgoing map's camera before the pointer moves.
            flushPendingViewport();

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
            set({ importing: true });
            try {
               const decoded = await decodeMapImage(file);
               const node = await setMapImage(id, { hash: decoded.hash, blob: decoded.blob, mime: decoded.mime, dims: decoded.dims });
               // A concurrent switch may have moved the pointer; only adopt if this is still the active map.
               if (node && get().activeMapId === id) set({ map: node, status: 'ready' });
               bumpRevision();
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
