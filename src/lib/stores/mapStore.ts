// -- Library Imports --
import { create } from 'zustand';

// -- Map Data Layer Imports --
import { getMap, renameMap, setMapImage, setMapTilesetStatus, updateViewport } from '@/lib/maps/mapRepository';
import { getMapBlob } from '@/lib/maps/mapAssetRepository';
import { createRegionWithChild, listRegions } from '@/lib/maps/mapRegionRepository';
import { createPoi, deletePin, listPins, movePin, updatePoi } from '@/lib/maps/mapPinRepository';
import { deleteRegionAndChild } from '@/lib/maps/mapCascade';
import { decodeMapImage } from '@/lib/maps/importMapImage';
import { buildTileset, isOversized } from '@/lib/maps/mapTiling';
import { startTileGeneration, type TileGenerationHandle } from '@/lib/maps/mapTileGeneration';
import { EMPTY_NAV, ascendTo, descend, parentIndex, renameTrailNode, type MapNavState } from '@/lib/maps/mapNavigation';

// -- Type Imports --
import type { MapDims, MapNode, MapPin, MapPoi, MapRegion, MapRegionBounds, MapTileset, RegionShape } from '@/lib/types/map';
import type { Viewport } from '@/lib/types/board';

/*
 * The React-facing view of the active map TAB, fronting the Dexie map repositories. A module-level
 * singleton (a bespoke store, NOT a specialized board): exactly one map tab is resident at a time,
 * because only the active tab's surface is mounted (desktop-only).
 *
 * A map tab is a WORKSPACE over a tree of nodes. `activeMapId` is the tab's ROOT; `nav` is the descent
 * marker (root -> current) and `map` is the currently displayed node. Entering a region descends into a
 * child node WITHIN the same tab; the breadcrumb walks back out. Live pan/zoom lives in the surface's own
 * React state; this store persists the debounced result per node. Every async load carries a `navRunId`
 * token so a fast enter -> back -> enter can never render a stale node. `revision` bumps on aggregate
 * writes for non-hook readers (mirrors `tagsStore`).
 */

/** Trailing-edge viewport persistence, keyed by node id, with an immediate flush for unmount/park. */
const VIEWPORT_SAVE_DEBOUNCE_MS = 300;

export type MapStatus = 'idle' | 'loading' | 'ready';

/** The active authoring tool: pan the map, drag out a region, or drop a POI. */
export type MapTool = 'pan' | 'region' | 'poi';

/** Default name for a freshly placed POI, until the user renames it. */
export const DEFAULT_POI_NAME = 'New point';

/** The primitive the region tool draws. Only rect + ellipse are authored today. */
export type RegionKind = 'rect' | 'ellipse';

/** A rectangle in the surface's screen (client) space; the region's on-screen box at enter time. */
export interface ScreenRect {
   x: number;
   y: number;
   width: number;
   height: number;
}

/** A running node transition, gated by `runId` so a superseding move cancels it cleanly. */
export interface MapTransition {
   runId: number;
   /** `enter` descends (grow from the region), `back` ascends (settle in). */
   kind: 'enter' | 'back';
   /** The entered region's on-screen box, so the child can grow from it. Null for a back/keyboard move. */
   fromRect: ScreenRect | null;
}

/** Full-res tile generation progress for the sharpening chip (oversized maps only). */
export interface TilingProgress {
   done: number;
   total: number;
}

export interface MapStoreState {
   /** The active map tab's ROOT id, or `null` when no map tab is active. Drives the workspace surface switch. */
   activeMapId: string | null;
   /** The descent marker: the ancestor trail (root -> current) and the displayed node id. */
   nav: MapNavState;
   /** The currently displayed node aggregate, or `null` while loading / when no map is active. */
   map: MapNode | null;
   /** The displayed node's child-regions. */
   regions: MapRegion[];
   /** The displayed node's pins. */
   pins: MapPin[];
   /** The ephemerally-selected pin id (a ring), or `null`. */
   selectedPinId: string | null;
   /** The POI whose detail window is open, or `null`. */
   openPoiId: string | null;
   /** Load state of {@link map}. */
   status: MapStatus;
   /** The active authoring tool. */
   tool: MapTool;
   /** The primitive the region tool draws (rect | ellipse). */
   regionKind: RegionKind;
   /** A running node transition (fly-in / settle), or `null`. */
   transition: MapTransition | null;
   /** True while an image import is decoding/storing (and, for an oversized image, generating the overview). */
   importing: boolean;
   /** Full-res tile progress while an oversized map's tiles stream in the background, else `null`. */
   tiling: TilingProgress | null;
   /** Bumped by every aggregate WRITE (image, rename, region), never by a viewport save. */
   revision: number;
   actions: {
      /** Points the store at the ROOT map `id` (or clears it with `null`), initializing the descent at the root. */
      point: (id: string | null) => void;
      /** Descends into `region`'s child node within the same tab, running the fly-in from `fromRect`. */
      enterRegion: (region: MapRegion, fromRect?: ScreenRect) => void;
      /** Ascends (or descends) to the trail entry at `index`, restoring that node's saved viewport. */
      goToTrailNode: (index: number) => void;
      /** Ascends one level (breadcrumb up / Esc). A no-op at the root. */
      goUp: () => void;
      /** Ends the transition with `runId` (called by the fly-in controller when its animation settles). */
      endTransition: (runId: number) => void;
      /** Sets the active authoring tool. */
      setTool: (tool: MapTool) => void;
      /** Sets the primitive the region tool draws (rect | ellipse). */
      setRegionKind: (kind: RegionKind) => void;
      /** Creates an empty child map + a region on the current node from a drawn `bounds` bbox, then refreshes. */
      createRegion: (bounds: MapRegionBounds) => Promise<void>;
      /** Deletes a region and its whole child subtree, then refreshes regions. */
      deleteRegion: (regionId: string) => Promise<void>;
      /** Places a POI at (x, y) on the current node, selects it, and opens its detail window for editing. */
      placePoi: (x: number, y: number) => Promise<void>;
      /** Moves a pin to (x, y): optimistic in-memory update + debounced-free persist. */
      movePin: (id: string, x: number, y: number) => void;
      /** Patches a POI's editable fields (name/icon/color/target/body), then persists. */
      updatePoi: (id: string, patch: Partial<Pick<MapPoi, 'name' | 'icon' | 'color' | 'target' | 'body'>>) => Promise<void>;
      /** Deletes a pin and (for a POI) its tag assignments, then refreshes pins. */
      deletePin: (id: string) => Promise<void>;
      /** Sets the ephemerally-selected pin (a ring), or clears it with `null`. */
      selectPin: (id: string | null) => void;
      /** Opens the detail window for POI `id`, or closes it with `null`. */
      openPoi: (id: string | null) => void;
      /** Imports an image onto the CURRENT node: decode + store + point the node at it. Shows the overlay. */
      setImage: (file: File) => Promise<void>;
      /** Renames the current node. */
      rename: (name: string) => Promise<void>;
      /** Queues a debounced persist of a node's camera (also cached in-session for instant restore). */
      saveViewport: (mapId: string, viewport: Viewport) => void;
      /** Immediately persists any pending viewport save (called on surface unmount and on park). */
      flushViewport: () => void;
   };
}

export const useMapStore = create<MapStoreState>()((set, get) => {
   // In-session per-node camera cache: freshest viewport for instant ascend-restore, kept out of store
   // state so per-frame pan never triggers a render. Cleared when the tab's root changes.
   let viewportCache: Record<string, Viewport> = {};
   // Pending viewport save, held so a park/unmount/descent can flush it before the marker moves.
   let pendingViewport: { mapId: string; viewport: Viewport } | null = null;
   let viewportTimer: ReturnType<typeof setTimeout> | null = null;
   // Monotonic tokens: `navRunId` guards async node loads; `transitionCounter` mints transition run ids.
   let navRunId = 0;
   let transitionCounter = 0;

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

   // The in-flight tile generation for the resident oversized node, cancelled on supersede/switch/close.
   let activeTiler: { mapId: string; handle: TileGenerationHandle } | null = null;

   /** Cancels any in-flight tile generation and clears the progress chip. */
   const cancelActiveTiler = (): void => {
      activeTiler?.handle.cancel();
      activeTiler = null;
      if (get().tiling) set({ tiling: null });
   };

   /**
    * Marks a node's tileset `status` and mirrors it into the in-memory node, but only while it is still the
    * displayed node (a descent/switch must not resurrect its state).
    */
   const applyTilesetStatus = async (mapId: string, status: MapTileset['status']): Promise<void> => {
      await setMapTilesetStatus(mapId, status);
      if (get().nav.currentNodeId !== mapId) return;
      set((state) => (state.map?.tileset ? { map: { ...state.map, tileset: { ...state.map.tileset, status } } } : {}));
   };

   /** Launches tile generation for node `mapId`, wiring progress/ready/error into the store. Returns its handle. */
   const launchTiling = (mapId: string, sourceHash: string, blob: Blob, dims: MapDims, tileset: MapTileset): TileGenerationHandle => {
      cancelActiveTiler();
      const handle = startTileGeneration(
         { sourceHash, blob, dims, tileset },
         {
            onProgress: (done, total) => {
               if (get().nav.currentNodeId === mapId) set({ tiling: { done, total } });
            },
            onReady: () => {
               void applyTilesetStatus(mapId, 'ready');
               if (get().nav.currentNodeId === mapId) set({ tiling: null });
               if (activeTiler?.mapId === mapId) activeTiler = null;
            },
            onError: () => {
               void applyTilesetStatus(mapId, 'error');
               if (get().nav.currentNodeId === mapId) set({ tiling: null });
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
      if (activeTiler?.mapId === node.id) return; // already running for this node
      const blob = await getMapBlob(node.imageAssetHash);
      if (!blob || get().nav.currentNodeId !== node.id) return;
      launchTiling(node.id, node.imageAssetHash, blob, node.dims, node.tileset);
   };

   /**
    * Loads node `nodeId` (aggregate + its regions) into the store, seeded with its cached-or-saved viewport.
    * Guarded by `runId` + the current marker: a superseding move (a newer enter/back/switch) leaves the
    * newer state untouched, so a fast toggle never renders a stale node.
    */
   const loadNode = async (nodeId: string, runId: number): Promise<void> => {
      const superseded = () => runId !== navRunId || get().nav.currentNodeId !== nodeId;
      const node = await getMap(nodeId);
      if (superseded()) return;
      if (!node) {
         set({ map: null, status: 'idle', regions: [] });
         return;
      }
      const [regions, pins] = await Promise.all([listRegions(nodeId), listPins(nodeId)]);
      if (superseded()) return;
      const cached = viewportCache[nodeId];
      set((state) => ({
         map: cached ? { ...node, viewport: cached } : node,
         status: 'ready',
         regions,
         pins,
         nav: renameTrailNode(state.nav, nodeId, node.name),
      }));
      void resumeTilingIfNeeded(node);
   };

   /** Begins a node transition, returning its run id (the fly-in controller ends it). */
   const beginTransition = (kind: MapTransition['kind'], fromRect: ScreenRect | null): number => {
      const runId = ++transitionCounter;
      set({ transition: { runId, kind, fromRect } });
      return runId;
   };

   return {
      activeMapId: null,
      nav: EMPTY_NAV,
      map: null,
      regions: [],
      pins: [],
      selectedPinId: null,
      openPoiId: null,
      status: 'idle',
      tool: 'pan',
      regionKind: 'rect',
      transition: null,
      importing: false,
      tiling: null,
      revision: 0,
      actions: {
         point: (id) => {
            const { activeMapId, nav } = get();
            // Same tab, descent already initialized: keep where the user is (don't reset to root on re-activate).
            if (id !== null && id === activeMapId && nav.currentNodeId !== null) return;
            if (id === null && activeMapId === null) return;

            flushPendingViewport();
            if (get().transition) set({ transition: null });
            cancelActiveTiler();
            viewportCache = {};
            const runId = ++navRunId;

            if (id === null) {
               set({ activeMapId: null, nav: EMPTY_NAV, map: null, regions: [], pins: [], selectedPinId: null, openPoiId: null, status: 'idle', tool: 'pan', transition: null, importing: false, tiling: null });
               return;
            }
            set({
               activeMapId: id,
               nav: { trail: [{ id, name: '' }], currentNodeId: id },
               map: null,
               regions: [],
               pins: [],
               selectedPinId: null,
               openPoiId: null,
               status: 'loading',
               tool: 'pan',
               transition: null,
               importing: false,
               tiling: null,
            });
            void loadNode(id, runId);
         },
         enterRegion: (region, fromRect) => {
            const currentNodeId = get().nav.currentNodeId;
            if (!currentNodeId || currentNodeId !== region.parentMapId) return; // stale region
            flushPendingViewport(); // persist the outgoing node's camera before the marker moves
            const runId = ++navRunId;
            beginTransition('enter', fromRect ?? null);
            set((state) => ({
               nav: descend(state.nav, { id: region.childMapId, name: region.label }),
               map: null,
               regions: [],
               pins: [],
               selectedPinId: null,
               openPoiId: null,
               status: 'loading',
               tool: 'pan',
            }));
            void loadNode(region.childMapId, runId);
         },
         goToTrailNode: (index) => {
            const nav = get().nav;
            const target = nav.trail[index];
            if (!target || target.id === nav.currentNodeId) return;
            flushPendingViewport();
            const runId = ++navRunId;
            beginTransition('back', null);
            set((state) => ({ nav: ascendTo(state.nav, index), map: null, regions: [], pins: [], selectedPinId: null, openPoiId: null, status: 'loading', tool: 'pan' }));
            void loadNode(target.id, runId);
         },
         goUp: () => {
            const index = parentIndex(get().nav);
            if (index !== null) get().actions.goToTrailNode(index);
         },
         endTransition: (runId) => {
            if (get().transition?.runId === runId) set({ transition: null });
         },
         setTool: (tool) => set({ tool }),
         setRegionKind: (regionKind) => set({ regionKind }),
         createRegion: async (bounds) => {
            const parentId = get().nav.currentNodeId;
            if (!parentId) return;
            // A drawn bbox becomes a unit shape carried by the transform: center = bbox center, scale = bbox
            // size (rect) or inscribed ellipse (same scale, unit circle). Rotation 0 (no gizmo yet).
            const shape: RegionShape = { kind: get().regionKind };
            const transform = {
               x: bounds.x + bounds.width / 2,
               y: bounds.y + bounds.height / 2,
               scaleX: bounds.width,
               scaleY: bounds.height,
               rotation: 0,
            };
            const { region } = await createRegionWithChild(parentId, shape, transform);
            if (get().nav.currentNodeId === parentId) set((state) => ({ regions: [...state.regions, region], tool: 'pan' }));
            bumpRevision();
         },
         deleteRegion: async (regionId) => {
            const parentId = get().nav.currentNodeId;
            await deleteRegionAndChild(regionId);
            if (parentId && get().nav.currentNodeId === parentId) set((state) => ({ regions: state.regions.filter((region) => region.id !== regionId) }));
            bumpRevision();
         },
         placePoi: async (x, y) => {
            const mapId = get().nav.currentNodeId;
            if (!mapId) return;
            const poi = await createPoi({ mapId, x, y, name: DEFAULT_POI_NAME });
            if (get().nav.currentNodeId === mapId) {
               set((state) => ({ pins: [...state.pins, poi], selectedPinId: poi.id, openPoiId: poi.id, tool: 'pan' }));
            }
            bumpRevision();
         },
         movePin: (id, x, y) => {
            // Optimistic in-memory move; persisted best-effort (a drag is frequent but small).
            set((state) => ({ pins: state.pins.map((pin) => (pin.id === id ? { ...pin, x, y } : pin)) }));
            void movePin(id, x, y).catch((error) => {
               console.error('Map pin move save failed:', error);
            });
         },
         updatePoi: async (id, patch) => {
            await updatePoi(id, patch);
            set((state) => ({ pins: state.pins.map((pin) => (pin.id === id && pin.kind === 'poi' ? { ...pin, ...patch } : pin)) }));
            bumpRevision();
         },
         deletePin: async (id) => {
            await deletePin(id);
            set((state) => ({
               pins: state.pins.filter((pin) => pin.id !== id),
               selectedPinId: state.selectedPinId === id ? null : state.selectedPinId,
               openPoiId: state.openPoiId === id ? null : state.openPoiId,
            }));
            bumpRevision();
         },
         selectPin: (id) => set({ selectedPinId: id }),
         openPoi: (id) => set({ openPoiId: id, ...(id ? { selectedPinId: id } : {}) }),
         setImage: async (file) => {
            const id = get().nav.currentNodeId;
            if (!id) return;
            cancelActiveTiler(); // a re-import supersedes any in-flight generation
            set({ importing: true, tiling: null });
            try {
               const decoded = await decodeMapImage(file);
               const oversized = isOversized(decoded.dims);
               const tileset = oversized ? buildTileset(decoded.dims) : null;
               const node = await setMapImage(id, { hash: decoded.hash, blob: decoded.blob, mime: decoded.mime, dims: decoded.dims, tileset });
               // A concurrent descent may have moved the marker; only adopt if this is still the displayed node.
               if (node && get().nav.currentNodeId === id) set({ map: node, status: 'ready' });
               bumpRevision();
               // Oversized: generate the overview + tiles. Keep the overlay up until the overview lands (the
               // map is then viewable); full-res tiles keep streaming behind the progress chip.
               if (oversized && tileset) {
                  const handle = launchTiling(id, decoded.hash, decoded.blob, decoded.dims, tileset);
                  await handle.overviewReady;
               }
            } finally {
               set({ importing: false });
            }
         },
         rename: async (name) => {
            const id = get().nav.currentNodeId;
            if (!id) return;
            await renameMap(id, name);
            if (get().nav.currentNodeId === id) {
               set((state) => ({
                  map: state.map ? { ...state.map, name } : state.map,
                  nav: renameTrailNode(state.nav, id, name),
               }));
            }
            bumpRevision();
         },
         saveViewport: (mapId, viewport) => {
            viewportCache[mapId] = viewport; // immediate in-session cache, no render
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

/** The active map tab's root id, reactive - drives the workspace surface switch. */
export const useActiveMapId = (): string | null => useMapStore((state) => state.activeMapId);
