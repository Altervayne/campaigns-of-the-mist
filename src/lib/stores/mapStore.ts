// -- Library Imports --
import { create } from 'zustand';
import cuid from 'cuid';

// -- Map Data Layer Imports --
import { getMap, renameMap, setMapImage, setMapScale, setMapTilesetStatus, updateAssembly, updateMeasurements, updatePaths, updateRootLegend, updateViewport } from '@/lib/maps/mapRepository';
import { getMapBlob, storeMapAsset } from '@/lib/maps/mapAssetRepository';
import { compositeAssembly } from '@/lib/maps/mapAssemblyComposite';
import { assemblyBounds } from '@/lib/maps/mapAssembly';
import { DEFAULT_PATH_LINE_STYLE, DEFAULT_PATH_SMOOTHNESS, DEFAULT_PATH_WIDTH, normalizePath } from '@/lib/maps/mapPath';
import { insertVertexAtSegment, moveVertex, removeVertex } from '@/lib/maps/mapPathEdit';
import { alignPositions, distributePositions, type AlignEdge, type DistributeAxis } from '@/lib/board/boardAlign';
import { createRegionWithChild, getRegionByChild, listRegions, updateRegion } from '@/lib/maps/mapRegionRepository';
import { countQuickPinsByLegendKey, createPoi, createQuickPin, deletePin, deleteQuickPinsByLegendKey, listPins, movePin, updatePoi } from '@/lib/maps/mapPinRepository';
import { collectSubtreeMapIds, deleteRegionAndChild } from '@/lib/maps/mapCascade';
import type { SnapTarget } from '@/lib/maps/mapSnap';
import { decodeMapImage } from '@/lib/maps/importMapImage';
import { buildTileset, isOversized } from '@/lib/maps/mapTiling';
import { startTileGeneration, type TileGenerationHandle } from '@/lib/maps/mapTileGeneration';
import { EMPTY_NAV, ascendTo, descend, parentIndex, renameTrailNode, type MapNavState } from '@/lib/maps/mapNavigation';

// -- Type Imports --
import type { AssemblyImage, MapAssembly, MapDims, MapMeasurement, MapNode, MapPath, MapPin, MapPoi, MapRegion, MapRegionBounds, MapScale, MapTileset, QuickPinType, RegionShape } from '@/lib/types/map';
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

/** The active authoring tool: select/move elements, drag out a region, drop a POI, stamp a quick-pin, calibrate scale, draw a route, measure a distance, or assemble source images. Panning rides every tool (right/middle/Space-Alt drag), so it is not a tool of its own. */
export type MapTool = 'select' | 'region' | 'poi' | 'quick' | 'calibrate' | 'path' | 'measure' | 'assemble';

/** Default scale for a freshly added assembly layer (natural size). */
const DEFAULT_ASSEMBLY_SCALE = 1;

/** Minimum uniform scale for an assembly layer, so a resize can never collapse it to zero. */
export const MIN_ASSEMBLY_SCALE = 0.02;

/** World-px stagger between successive freshly-added assembly layers, so they don't stack exactly. */
const ASSEMBLY_ADD_STAGGER = 48;

/** Default name for a freshly placed POI, until the user renames it. */
export const DEFAULT_POI_NAME = 'New point';

/** The primitive the region tool draws. Only rect + ellipse are authored today. */
export type RegionKind = 'rect' | 'ellipse';

/** The measurement the measure tool draws: a two-point ruler or a center + edge compass. */
export type MeasureKind = 'ruler' | 'compass';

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
   /** The ephemerally-selected region id (a highlight), or `null`. At most one of pin/region/path is selected. */
   selectedRegionId: string | null;
   /** The ephemerally-selected path id (a highlight), or `null`. At most one of pin/region/path/measurement is selected. */
   selectedPathId: string | null;
   /** The ephemerally-selected measurement id (a highlight), or `null`. At most one of pin/region/path/measurement is selected. */
   selectedMeasurementId: string | null;
   /** The active vertex handle of the selected path (for keyboard delete), or `null`. Ephemeral, never persisted. */
   activeVertex: { pathId: string; index: number } | null;
   /** The POI whose detail window is open, or `null`. At most one place window (POI or region) is open. */
   openPoiId: string | null;
   /** The region whose detail window is open, or `null`. At most one place window (POI or region) is open. */
   openRegionId: string | null;
   /** The selected assembly layer ids (multi-select for align/distribute), empty when none. Assemble mode only. */
   selectedAssemblyIds: string[];
   /** The toolbar swatch's armed colour: new POIs/regions adopt it, and it mirrors a selection's colour. */
   activeColor: string | undefined;
   /** The tree's quick-pin legend (loaded from the ROOT node, shared across every node of the tab). */
   legend: QuickPinType[];
   /** Legend keys the user has DIMMED (an ephemeral filter - dim-not-hide; stamps stay, just faded). */
   dimmedLegendKeys: string[];
   /** The legend type the quick tool stamps, or `null`. Set by the picker, kept armed for rapid stamping. */
   armedLegendKey: string | null;
   /** Load state of {@link map}. */
   status: MapStatus;
   /** The active authoring tool. */
   tool: MapTool;
   /** The primitive the region tool draws (rect | ellipse). */
   regionKind: RegionKind;
   /** The measurement the measure tool draws (ruler | compass). */
   measureKind: MeasureKind;
   /** Whether the measurements layer is shown (session-level view state, never persisted). */
   measurementsVisible: boolean;
   /** The live snap target caught during a drawing/editing gesture (drives the on-map marker), or `null`. Ephemeral. */
   snapIndicator: SnapTarget | null;
   /** A running node transition (fly-in / settle), or `null`. */
   transition: MapTransition | null;
   /** Live camera zoom of the resident surface, published for the chrome toolbar's readout (1 = 100%). */
   liveZoom: number;
   /** Bumped by the toolbar's Fit control; the surface watches it and re-frames (a one-way request signal). */
   fitNonce: number;
   /** Bumped by the minimap to recenter the camera on {@link centerTarget} (a one-way request signal). */
   centerNonce: number;
   /** The world (level-0) point the pending {@link centerNonce} recenters onto, or `null`. */
   centerTarget: { x: number; y: number } | null;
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
      /** Sets the measurement the measure tool draws (ruler | compass). */
      setMeasureKind: (kind: MeasureKind) => void;
      /** Creates an empty child map + a region on the current node from a drawn `bounds` bbox, then opens its detail in edit. */
      createRegion: (bounds: MapRegionBounds) => Promise<void>;
      /** Deletes a region and its whole child subtree (+ its tag assignments), then refreshes regions. */
      deleteRegion: (regionId: string) => Promise<void>;
      /** Patches a region's detail fields (name/description/cover/colour/texture/scale), then persists. */
      updateRegionDetail: (id: string, patch: Partial<Pick<MapRegion, 'label' | 'body' | 'coverAssetHash' | 'color' | 'texture' | 'textureScale'>>) => Promise<void>;
      /** In-memory-only texture-scale preview for a live slider drag; persist via updateRegionDetail on release. */
      previewRegionTextureScale: (id: string, scale: number) => void;
      /** Moves a region to world (x, y): optimistic in-memory update + best-effort persist (mirrors movePin). */
      moveRegion: (id: string, x: number, y: number) => void;
      /** Opens the detail window for region `id`, or closes it with `null` (closes any open POI window too). */
      openRegion: (id: string | null) => void;
      /** Places a POI at (x, y) on the current node, selects it, and opens its detail window for editing. */
      placePoi: (x: number, y: number) => Promise<void>;
      /** Moves a pin to (x, y): optimistic in-memory update + debounced-free persist. */
      movePin: (id: string, x: number, y: number) => void;
      /** Patches a POI's editable fields (name/icon/color/target/body/cover), then persists. */
      updatePoi: (id: string, patch: Partial<Pick<MapPoi, 'name' | 'icon' | 'color' | 'target' | 'body' | 'coverAssetHash'>>) => Promise<void>;
      /** Deletes a pin and (for a POI) its tag assignments, then refreshes pins. */
      deletePin: (id: string) => Promise<void>;
      /** Sets the ephemerally-selected pin (a ring), or clears it with `null`. Clears any region/path selection. */
      selectPin: (id: string | null) => void;
      /** Sets the ephemerally-selected region (a highlight), or clears it with `null`. Clears any pin/path selection. */
      selectRegion: (id: string | null) => void;
      /** Sets the ephemerally-selected path (a highlight), or clears it with `null`. Clears any pin/region/measurement selection. */
      selectPath: (id: string | null) => void;
      /** Sets the ephemerally-selected measurement (a highlight), or clears it with `null`. Clears any pin/region/path selection. */
      selectMeasurement: (id: string | null) => void;
      /** Clears any pin/region/path/measurement selection. */
      clearSelection: () => void;
      /** Deletes the selected region, pin, path, or measurement (whichever is set), then clears the selection. */
      deleteSelection: () => Promise<void>;
      /** Appends a saved route from world-coord point pairs, persists, and selects it (drops to select). */
      addPath: (points: number[], opts?: { color?: string; smoothness?: number; lineStyle?: MapPath['lineStyle']; width?: number }) => void;
      /** Patches a saved path's style fields, then persists (a discrete edit; use previewPath for a slider drag). */
      updatePath: (id: string, patch: Partial<Pick<MapPath, 'color' | 'smoothness' | 'lineStyle' | 'width' | 'label'>>) => Promise<void>;
      /** In-memory-only path patch for a live slider drag; persist on release via {@link commitPaths}. */
      previewPath: (id: string, patch: Partial<Pick<MapPath, 'smoothness' | 'width'>>) => void;
      /** Optimistic in-memory translate of a path to absolute `points`; persist on release via {@link commitPaths}. */
      movePath: (id: string, points: number[]) => void;
      /** Optimistic in-memory move of one vertex to world (x, y); persist on release via {@link commitPaths}. */
      movePathVertex: (id: string, index: number, x: number, y: number) => void;
      /** Inserts a vertex (x, y) into a path's segment `segIndex`, persists, and makes the new vertex active. */
      insertPathVertex: (id: string, segIndex: number, x: number, y: number) => void;
      /** Deletes a path's vertex, persisting; a no-op at the two-vertex floor. Clears the active vertex. */
      deletePathVertex: (id: string, index: number) => void;
      /** Persists the current in-memory paths (called on a move/slider release). */
      commitPaths: () => void;
      /** Sets (or clears with `null`) the active vertex handle of the selected path. */
      setActiveVertex: (value: { pathId: string; index: number } | null) => void;
      /** Deletes a saved path, then clears the selection if it was selected. */
      deletePath: (id: string) => Promise<void>;
      /** Appends a measurement from world-coord point pairs, persists, selects it, and drops to the select tool. */
      addMeasurement: (kind: MeasureKind, points: number[], opts?: { color?: string }) => void;
      /** Patches a measurement's colour, then persists. */
      updateMeasurement: (id: string, patch: Partial<Pick<MapMeasurement, 'color'>>) => Promise<void>;
      /** Optimistic in-memory translate of a measurement to absolute `points`; persist on release via {@link commitMeasurements}. */
      moveMeasurement: (id: string, points: number[]) => void;
      /** Persists the current in-memory measurements (called on a move release; mirrors {@link commitPaths}). */
      commitMeasurements: () => void;
      /** Deletes a measurement, then clears the selection if it was selected. */
      deleteMeasurement: (id: string) => Promise<void>;
      /** Toggles the measurements layer's visibility (session-level view state). */
      toggleMeasurementsVisible: () => void;
      /** Publishes (or clears with `null`) the live snap marker's target. Ephemeral, never persisted. */
      setSnapIndicator: (value: SnapTarget | null) => void;
      /** Opens the detail window for POI `id`, or closes it with `null`. */
      openPoi: (id: string | null) => void;
      /** Creates a legend TYPE on the tree's root, arms it for stamping, and persists. Returns its key. */
      createQuickPinType: (input: { shape: QuickPinType['shape']; icon?: string; color: string; label: string }) => Promise<string>;
      /** Patches a legend type's style/label (re-skins all its stamps at once), then persists. */
      updateQuickPinType: (key: string, patch: Partial<Pick<QuickPinType, 'shape' | 'icon' | 'color' | 'label'>>) => Promise<void>;
      /** Counts a legend type's stamps across the whole tree (for the delete confirm). */
      countStampsOfType: (key: string) => Promise<number>;
      /** Deletes a legend type AND every stamp of it across the tree, then persists (dangling stamps have no style). */
      deleteQuickPinType: (key: string) => Promise<void>;
      /** Arms a legend type for the quick tool, or clears the armed type with `null`. */
      armLegendKey: (key: string | null) => void;
      /** Stamps a quick-pin of the armed legend type at (x, y) on the current node. A no-op with nothing armed. */
      stampQuickPin: (x: number, y: number) => Promise<void>;
      /** Toggles a legend key's DIMMED filter state (dim-not-hide). */
      toggleLegendDim: (key: string) => void;
      /** Clears the dimmed-legend filter (shows every type at full strength). */
      clearLegendDim: () => void;
      /** Sets the toolbar swatch's armed colour (adopted by new placements), or clears it with `undefined`. */
      setActiveColor: (color: string | undefined) => void;
      /** Imports an image onto the CURRENT node: decode + store + point the node at it. Shows the overlay. */
      setImage: (file: File) => Promise<void>;
      /** Enters assemble mode; seeds the assembly with the baked image as its first layer when it has none yet. */
      enterAssemble: () => Promise<void>;
      /** Decodes + stores `file`, then appends it as a new top layer of the current node's assembly. */
      addAssemblyImage: (file: Blob) => Promise<void>;
      /** Moves a layer to world (x, y): in-memory only during a drag. Persist on release via {@link commitAssembly}. */
      moveAssemblyImage: (id: string, x: number, y: number) => void;
      /** Sets a layer's uniform scale (clamped > 0): in-memory only. Persist on release via {@link commitAssembly}. */
      scaleAssemblyImage: (id: string, scale: number) => void;
      /** Persists the current in-memory assembly (called on a drag/resize release). */
      commitAssembly: () => void;
      /** Restacks a layer to the front or back of the assembly, then persists. */
      restackAssemblyImage: (id: string, to: 'front' | 'back') => void;
      /** Removes a layer from the assembly, then persists. Retains its source asset (the sweep reclaims orphans). */
      removeAssemblyImage: (id: string) => void;
      /** Aligns the multi-selected layers to a shared edge/center of their bounding box, then persists. */
      alignAssemblyImages: (edge: AlignEdge) => void;
      /** Distributes the multi-selected layers to equal gaps on an axis, then persists. */
      distributeAssemblyImages: (axis: DistributeAxis) => void;
      /** Sets the assembly selection: replaces it with `id`, adds/removes when `additive`, or clears with `null`. */
      selectAssemblyImage: (id: string | null, additive?: boolean) => void;
      /** Composites every layer into one raster and runs it through the import path, retaining the source layers. */
      bakeAssembly: () => Promise<void>;
      /** Sets (or clears with `null`) a node's real-world scale. A non-undoable direct write. */
      setScale: (nodeId: string, scale: MapScale | null) => Promise<void>;
      /** Renames the current node. */
      rename: (name: string) => Promise<void>;
      /** Queues a debounced persist of a node's camera (also cached in-session for instant restore). */
      saveViewport: (mapId: string, viewport: Viewport) => void;
      /** Immediately persists any pending viewport save (called on surface unmount and on park). */
      flushViewport: () => void;
      /** Publishes the surface's live zoom for the toolbar readout. */
      setLiveZoom: (zoom: number) => void;
      /** Requests a fit-to-view on the resident surface (from the toolbar's Fit control). */
      requestFit: () => void;
      /** Requests a recenter of the resident surface onto world (x, y) (from the minimap). */
      centerOn: (x: number, y: number) => void;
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
         map: withNormalizedPaths(cached ? { ...node, viewport: cached } : node),
         status: 'ready',
         regions,
         pins,
         nav: renameTrailNode(state.nav, nodeId, node.name),
      }));
      void resumeTilingIfNeeded(node);
   };

   /**
    * Loads the tree's quick-pin legend from its ROOT node into the store. The legend lives on the root only
    * but is shared tree-wide, so it loads once per tab (at `point`) and survives descent/ascent. Guarded by
    * `runId` + the active root so a superseding tab switch never adopts a stale legend.
    */
   const loadLegend = async (rootId: string, runId: number): Promise<void> => {
      const root = await getMap(rootId);
      if (runId !== navRunId || get().activeMapId !== rootId) return;
      set({ legend: root?.legend ?? [] });
   };

   /** Persists the current in-memory legend onto the active tree's ROOT node (best-effort). */
   const persistLegend = (legend: QuickPinType[]): void => {
      const rootId = get().activeMapId;
      if (!rootId) return;
      void updateRootLegend(rootId, legend).catch((error) => {
         console.error('Map legend save failed:', error);
      });
   };

   /** Begins a node transition, returning its run id (the fly-in controller ends it). */
   const beginTransition = (kind: MapTransition['kind'], fromRect: ScreenRect | null): number => {
      const runId = ++transitionCounter;
      set({ transition: { runId, kind, fromRect } });
      return runId;
   };

   /**
    * Points node `id` at a freshly decoded image: stores the bytes, sets the node image (clearing its
    * viewport), and for an oversized source kicks tile generation and waits for the overview. Shared by a
    * single import and the assembly bake, so both take the identical decode -> store -> tile path.
    */
   const importDecodedOntoNode = async (id: string, decoded: { hash: string; blob: Blob; mime: string; dims: MapDims }): Promise<void> => {
      const oversized = isOversized(decoded.dims);
      const tileset = oversized ? buildTileset(decoded.dims) : null;
      const node = await setMapImage(id, { hash: decoded.hash, blob: decoded.blob, mime: decoded.mime, dims: decoded.dims, tileset });
      // A concurrent descent may have moved the marker; only adopt if this is still the displayed node.
      if (node && get().nav.currentNodeId === id) set({ map: withNormalizedPaths(node), status: 'ready' });
      bumpRevision();
      // Oversized: generate the overview + tiles. Keep the overlay up until the overview lands (the map is
      // then viewable); full-res tiles keep streaming behind the progress chip.
      if (oversized && tileset) {
         const handle = launchTiling(id, decoded.hash, decoded.blob, decoded.dims, tileset);
         await handle.overviewReady;
      }
   };

   /** Persists a node's assembly and mirrors it onto the in-memory node when it is still displayed. */
   const persistAssembly = (nodeId: string, images: AssemblyImage[]): void => {
      const assembly: MapAssembly = { images };
      void updateAssembly(nodeId, assembly).catch((error) => {
         console.error('Map assembly save failed:', error);
      });
      if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, assembly } } : {}));
   };

   /** Backfills a freshly-loaded node's stored paths to the current model (a no-op when it has none). */
   const withNormalizedPaths = (node: MapNode): MapNode => (node.paths ? { ...node, paths: node.paths.map(normalizePath) } : node);

   /** Persists a node's saved paths and mirrors them onto the in-memory node when it is still displayed. */
   const persistPaths = (nodeId: string, paths: MapPath[]): void => {
      void updatePaths(nodeId, paths).catch((error) => {
         console.error('Map paths save failed:', error);
      });
      if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, paths } } : {}));
   };

   /** Updates one saved path in memory (no persist), returning quietly when the node/path is gone. */
   const patchPathInMemory = (id: string, patch: Partial<MapPath>): void => {
      set((state) => {
         const paths = state.map?.paths;
         if (!paths) return {};
         return { map: { ...state.map!, paths: paths.map((path) => (path.id === id ? { ...path, ...patch } : path)) } };
      });
   };

   /** Persists a node's measurements and mirrors them onto the in-memory node when it is still displayed. */
   const persistMeasurements = (nodeId: string, measurements: MapMeasurement[]): void => {
      void updateMeasurements(nodeId, measurements).catch((error) => {
         console.error('Map measurements save failed:', error);
      });
      if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, measurements } } : {}));
   };

   /** Updates one measurement in memory (no persist), returning quietly when the node/measurement is gone. */
   const patchMeasurementInMemory = (id: string, patch: Partial<MapMeasurement>): void => {
      set((state) => {
         const measurements = state.map?.measurements;
         if (!measurements) return {};
         return { map: { ...state.map!, measurements: measurements.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)) } };
      });
   };

   /** Updates one assembly layer in memory (no persist), returning quietly when the node/layer is gone. */
   const patchAssemblyImage = (id: string, patch: Partial<AssemblyImage>): void => {
      set((state) => {
         const images = state.map?.assembly?.images;
         if (!images) return {};
         return { map: { ...state.map!, assembly: { images: images.map((image) => (image.id === id ? { ...image, ...patch } : image)) } } };
      });
   };

   return {
      activeMapId: null,
      nav: EMPTY_NAV,
      map: null,
      regions: [],
      pins: [],
      selectedPinId: null,
      selectedRegionId: null,
      selectedPathId: null,
      selectedMeasurementId: null,
      activeVertex: null,
      openPoiId: null,
      openRegionId: null,
      selectedAssemblyIds: [],
      activeColor: undefined,
      legend: [],
      dimmedLegendKeys: [],
      armedLegendKey: null,
      status: 'idle',
      tool: 'select',
      regionKind: 'rect',
      measureKind: 'ruler',
      measurementsVisible: true,
      snapIndicator: null,
      transition: null,
      liveZoom: 1,
      fitNonce: 0,
      centerNonce: 0,
      centerTarget: null,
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
               set({ activeMapId: null, nav: EMPTY_NAV, map: null, regions: [], pins: [], selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null, openPoiId: null, openRegionId: null, selectedAssemblyIds: [], legend: [], dimmedLegendKeys: [], armedLegendKey: null, status: 'idle', tool: 'select', transition: null, importing: false, tiling: null });
               return;
            }
            set({
               activeMapId: id,
               nav: { trail: [{ id, name: '' }], currentNodeId: id },
               map: null,
               regions: [],
               pins: [],
               selectedPinId: null,
               selectedRegionId: null,
               selectedPathId: null,
               selectedMeasurementId: null,
               activeVertex: null,
               openPoiId: null,
               openRegionId: null,
               selectedAssemblyIds: [],
               legend: [],
               dimmedLegendKeys: [],
               armedLegendKey: null,
               status: 'loading',
               tool: 'select',
               transition: null,
               importing: false,
               tiling: null,
            });
            void loadNode(id, runId);
            void loadLegend(id, runId);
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
               selectedRegionId: null,
               selectedPathId: null,
               selectedMeasurementId: null,
               activeVertex: null,
               openPoiId: null,
               openRegionId: null,
               status: 'loading',
               tool: 'select',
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
            set((state) => ({ nav: ascendTo(state.nav, index), map: null, regions: [], pins: [], selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null, openPoiId: null, openRegionId: null, status: 'loading', tool: 'select' }));
            void loadNode(target.id, runId);
         },
         goUp: () => {
            const index = parentIndex(get().nav);
            if (index !== null) get().actions.goToTrailNode(index);
         },
         endTransition: (runId) => {
            if (get().transition?.runId === runId) set({ transition: null });
         },
         setTool: (tool) => set({ tool, selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null, selectedAssemblyIds: [], snapIndicator: null }),
         setRegionKind: (regionKind) => set({ regionKind }),
         setMeasureKind: (measureKind) => set({ measureKind }),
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
            // A fresh region adopts the toolbar's armed colour (when set).
            const { region } = await createRegionWithChild(parentId, shape, transform, '', get().activeColor);
            // A fresh region opens its detail window (in edit, via the window's default-name heuristic) so it
            // can be named, mirroring a freshly-placed POI. Closes any open POI window (one place window at a time).
            if (get().nav.currentNodeId === parentId) set((state) => ({ regions: [...state.regions, region], tool: 'select', openRegionId: region.id, openPoiId: null }));
            bumpRevision();
         },
         deleteRegion: async (regionId) => {
            const parentId = get().nav.currentNodeId;
            await deleteRegionAndChild(regionId);
            if (parentId && get().nav.currentNodeId === parentId) {
               set((state) => ({
                  regions: state.regions.filter((region) => region.id !== regionId),
                  openRegionId: state.openRegionId === regionId ? null : state.openRegionId,
                  selectedRegionId: state.selectedRegionId === regionId ? null : state.selectedRegionId,
               }));
            }
            bumpRevision();
         },
         updateRegionDetail: async (id, patch) => {
            await updateRegion(id, patch);
            // A region's label IS its child map's name; keep the child in sync so the breadcrumb shows the name
            // you gave the region (the child load would otherwise overwrite the crumb with the child's own name).
            if (patch.label !== undefined) {
               const childMapId = get().regions.find((region) => region.id === id)?.childMapId;
               if (childMapId) await renameMap(childMapId, patch.label);
            }
            set((state) => ({ regions: state.regions.map((region) => (region.id === id ? { ...region, ...patch } : region)) }));
            bumpRevision();
         },
         previewRegionTextureScale: (id, scale) => {
            // In-memory only: the map re-skins live as the slider drags; the release persists once.
            set((state) => ({ regions: state.regions.map((region) => (region.id === id ? { ...region, textureScale: scale } : region)) }));
            bumpRevision();
         },
         moveRegion: (id, x, y) => {
            // Optimistic in-memory move; persisted best-effort (mirrors movePin). No revision bump per move.
            const region = get().regions.find((entry) => entry.id === id);
            if (!region) return;
            const transform = { ...region.transform, x, y };
            set((state) => ({ regions: state.regions.map((entry) => (entry.id === id ? { ...entry, transform } : entry)) }));
            void updateRegion(id, { transform }).catch((error) => {
               console.error('Map region move save failed:', error);
            });
         },
         openRegion: (id) => set({ openRegionId: id, openPoiId: null }),
         placePoi: async (x, y) => {
            const mapId = get().nav.currentNodeId;
            if (!mapId) return;
            // A fresh POI adopts the toolbar's armed colour (when set).
            const poi = await createPoi({ mapId, x, y, name: DEFAULT_POI_NAME, color: get().activeColor });
            if (get().nav.currentNodeId === mapId) {
               set((state) => ({ pins: [...state.pins, poi], selectedPinId: poi.id, openPoiId: poi.id, openRegionId: null, tool: 'select' }));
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
         selectPin: (id) => set({ selectedPinId: id, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null }),
         selectRegion: (id) => set({ selectedRegionId: id, selectedPinId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null }),
         selectPath: (id) => set({ selectedPathId: id, selectedPinId: null, selectedRegionId: null, selectedMeasurementId: null, activeVertex: null }),
         selectMeasurement: (id) => set({ selectedMeasurementId: id, selectedPinId: null, selectedRegionId: null, selectedPathId: null, activeVertex: null }),
         clearSelection: () => set({ selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null }),
         deleteSelection: async () => {
            const { selectedRegionId, selectedPinId, selectedPathId, selectedMeasurementId, actions } = get();
            if (selectedRegionId) await actions.deleteRegion(selectedRegionId);
            else if (selectedPinId) await actions.deletePin(selectedPinId);
            else if (selectedPathId) await actions.deletePath(selectedPathId);
            else if (selectedMeasurementId) await actions.deleteMeasurement(selectedMeasurementId);
            set({ selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null });
         },
         addPath: (points, opts) => {
            const nodeId = get().nav.currentNodeId;
            const node = get().map;
            if (!nodeId || !node) return;
            const color = opts?.color ?? get().activeColor;
            const path: MapPath = {
               id: cuid(),
               points,
               smoothness: opts?.smoothness ?? DEFAULT_PATH_SMOOTHNESS,
               lineStyle: opts?.lineStyle ?? DEFAULT_PATH_LINE_STYLE,
               width: opts?.width ?? DEFAULT_PATH_WIDTH,
               ...(color ? { color } : {}),
            };
            const paths = [...(node.paths ?? []), path];
            persistPaths(nodeId, paths);
            // Drop to select and select the new path so restyle/move/delete are immediately usable.
            if (get().nav.currentNodeId === nodeId) set({ tool: 'select', selectedPathId: path.id, selectedMeasurementId: null, activeVertex: null, selectedPinId: null, selectedRegionId: null, selectedAssemblyIds: [] });
            bumpRevision();
         },
         updatePath: async (id, patch) => {
            const nodeId = get().nav.currentNodeId;
            const paths = get().map?.paths;
            if (!nodeId || !paths) return;
            const next = paths.map((path) => (path.id === id ? { ...path, ...patch } : path));
            await updatePaths(nodeId, next);
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, paths: next } } : {}));
            bumpRevision();
         },
         previewPath: (id, patch) => patchPathInMemory(id, patch),
         movePath: (id, points) => patchPathInMemory(id, { points }),
         movePathVertex: (id, index, x, y) => {
            const path = get().map?.paths?.find((entry) => entry.id === id);
            if (!path) return;
            const next = moveVertex(path.points, index, x, y);
            if (next !== path.points) patchPathInMemory(id, { points: next });
         },
         insertPathVertex: (id, segIndex, x, y) => {
            const nodeId = get().nav.currentNodeId;
            const paths = get().map?.paths;
            const path = paths?.find((entry) => entry.id === id);
            if (!nodeId || !paths || !path) return;
            const next = insertVertexAtSegment(path.points, segIndex, x, y);
            if (next === path.points) return;
            persistPaths(nodeId, paths.map((entry) => (entry.id === id ? { ...entry, points: next } : entry)));
            set({ activeVertex: { pathId: id, index: segIndex + 1 } });
            bumpRevision();
         },
         deletePathVertex: (id, index) => {
            const nodeId = get().nav.currentNodeId;
            const paths = get().map?.paths;
            const path = paths?.find((entry) => entry.id === id);
            if (!nodeId || !paths || !path) return;
            const next = removeVertex(path.points, index); // same ref at the two-vertex floor
            if (next === path.points) return;
            persistPaths(nodeId, paths.map((entry) => (entry.id === id ? { ...entry, points: next } : entry)));
            set({ activeVertex: null });
            bumpRevision();
         },
         commitPaths: () => {
            const nodeId = get().nav.currentNodeId;
            const paths = get().map?.paths;
            if (nodeId && paths) persistPaths(nodeId, paths);
         },
         setActiveVertex: (value) => set({ activeVertex: value }),
         deletePath: async (id) => {
            const nodeId = get().nav.currentNodeId;
            const paths = get().map?.paths;
            if (!nodeId || !paths) return;
            const next = paths.filter((path) => path.id !== id);
            await updatePaths(nodeId, next);
            set((state) => ({
               map: state.map && get().nav.currentNodeId === nodeId ? { ...state.map, paths: next } : state.map,
               selectedPathId: state.selectedPathId === id ? null : state.selectedPathId,
               activeVertex: state.activeVertex?.pathId === id ? null : state.activeVertex,
            }));
            bumpRevision();
         },
         addMeasurement: (kind, points, opts) => {
            const nodeId = get().nav.currentNodeId;
            const node = get().map;
            if (!nodeId || !node) return;
            const color = opts?.color ?? get().activeColor;
            const measurement: MapMeasurement = { id: cuid(), kind, points, ...(color ? { color } : {}) };
            const measurements = [...(node.measurements ?? []), measurement];
            persistMeasurements(nodeId, measurements);
            // Stay armed - a ruler/compass session lays down many; recolour/move/delete happen later via select.
            bumpRevision();
         },
         updateMeasurement: async (id, patch) => {
            const nodeId = get().nav.currentNodeId;
            const measurements = get().map?.measurements;
            if (!nodeId || !measurements) return;
            const next = measurements.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
            await updateMeasurements(nodeId, next);
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, measurements: next } } : {}));
            bumpRevision();
         },
         moveMeasurement: (id, points) => patchMeasurementInMemory(id, { points }),
         commitMeasurements: () => {
            const nodeId = get().nav.currentNodeId;
            const measurements = get().map?.measurements;
            if (nodeId && measurements) persistMeasurements(nodeId, measurements);
         },
         deleteMeasurement: async (id) => {
            const nodeId = get().nav.currentNodeId;
            const measurements = get().map?.measurements;
            if (!nodeId || !measurements) return;
            const next = measurements.filter((entry) => entry.id !== id);
            await updateMeasurements(nodeId, next);
            set((state) => ({
               map: state.map && get().nav.currentNodeId === nodeId ? { ...state.map, measurements: next } : state.map,
               selectedMeasurementId: state.selectedMeasurementId === id ? null : state.selectedMeasurementId,
            }));
            bumpRevision();
         },
         toggleMeasurementsVisible: () => set((state) => ({ measurementsVisible: !state.measurementsVisible })),
         setSnapIndicator: (value) => set((state) => (state.snapIndicator === value ? {} : { snapIndicator: value })),
         openPoi: (id) => set({ openPoiId: id, openRegionId: null, ...(id ? { selectedPinId: id } : {}) }),
         createQuickPinType: async (input) => {
            const type: QuickPinType = { key: cuid(), shape: input.shape, color: input.color, label: input.label, ...(input.icon ? { icon: input.icon } : {}) };
            const legend = [...get().legend, type];
            set({ legend, armedLegendKey: type.key });
            persistLegend(legend);
            return type.key;
         },
         updateQuickPinType: async (key, patch) => {
            // A stamp carries only its `legendKey`, so patching the type re-skins every stamp of it at once.
            const legend = get().legend.map((type) => (type.key === key ? { ...type, ...patch } : type));
            set({ legend });
            persistLegend(legend);
         },
         countStampsOfType: async (key) => {
            const rootId = get().activeMapId;
            if (!rootId) return 0;
            const mapIds = await collectSubtreeMapIds(rootId);
            return countQuickPinsByLegendKey(mapIds, key);
         },
         deleteQuickPinType: async (key) => {
            const rootId = get().activeMapId;
            const legend = get().legend.filter((type) => type.key !== key);
            // Delete the type's stamps across the WHOLE tree: a stamp with no backing type has no style at all.
            if (rootId) {
               const mapIds = await collectSubtreeMapIds(rootId);
               await deleteQuickPinsByLegendKey(mapIds, key);
            }
            set((state) => ({
               legend,
               pins: state.pins.filter((pin) => !(pin.kind === 'quick' && pin.legendKey === key)),
               dimmedLegendKeys: state.dimmedLegendKeys.filter((dimmed) => dimmed !== key),
               armedLegendKey: state.armedLegendKey === key ? null : state.armedLegendKey,
            }));
            persistLegend(legend);
            bumpRevision();
         },
         armLegendKey: (key) => set({ armedLegendKey: key }),
         stampQuickPin: async (x, y) => {
            const mapId = get().nav.currentNodeId;
            const legendKey = get().armedLegendKey;
            if (!mapId || !legendKey) return;
            const pin = await createQuickPin({ mapId, legendKey, x, y });
            if (get().nav.currentNodeId === mapId) set((state) => ({ pins: [...state.pins, pin] }));
            bumpRevision();
         },
         toggleLegendDim: (key) =>
            set((state) => ({
               dimmedLegendKeys: state.dimmedLegendKeys.includes(key)
                  ? state.dimmedLegendKeys.filter((dimmed) => dimmed !== key)
                  : [...state.dimmedLegendKeys, key],
            })),
         clearLegendDim: () => set({ dimmedLegendKeys: [] }),
         setActiveColor: (color) => set({ activeColor: color }),
         setImage: async (file) => {
            const id = get().nav.currentNodeId;
            if (!id) return;
            cancelActiveTiler(); // a re-import supersedes any in-flight generation
            set({ importing: true, tiling: null });
            try {
               const decoded = await decodeMapImage(file);
               await importDecodedOntoNode(id, decoded);
            } finally {
               set({ importing: false });
            }
         },
         enterAssemble: async () => {
            const node = get().map;
            if (!node) return;
            // Seed the assembly with the baked image as its base layer the first time in, so Assemble reads
            // as "add more onto this map" rather than a blank slate. A fresh (imageless) node starts empty.
            if ((!node.assembly || node.assembly.images.length === 0) && node.imageAssetHash && node.dims) {
               const seed: AssemblyImage = { id: cuid(), assetHash: node.imageAssetHash, dims: node.dims, x: 0, y: 0, scale: DEFAULT_ASSEMBLY_SCALE, rotation: 0, z: 0 };
               await updateAssembly(node.id, { images: [seed] });
               if (get().nav.currentNodeId === node.id) set((state) => (state.map ? { map: { ...state.map, assembly: { images: [seed] } } } : {}));
            }
            set({ tool: 'assemble', selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null, selectedAssemblyIds: [], openPoiId: null, openRegionId: null });
            bumpRevision();
         },
         addAssemblyImage: async (file) => {
            const id = get().nav.currentNodeId;
            if (!id) return;
            const decoded = await decodeMapImage(file);
            await storeMapAsset({ hash: decoded.hash, blob: decoded.blob, mime: decoded.mime, width: decoded.dims.width, height: decoded.dims.height, byteSize: decoded.blob.size });
            if (get().nav.currentNodeId !== id) return;
            const images = get().map?.assembly?.images ?? [];
            // Stack a new layer just off the current bounds' top-left, above everything, and select it.
            const bounds = assemblyBounds(images);
            const offset = images.length * ASSEMBLY_ADD_STAGGER;
            const layer: AssemblyImage = {
               id: cuid(),
               assetHash: decoded.hash,
               dims: decoded.dims,
               x: (bounds?.x ?? 0) + offset,
               y: (bounds?.y ?? 0) + offset,
               scale: DEFAULT_ASSEMBLY_SCALE,
               rotation: 0,
               z: images.reduce((max, image) => Math.max(max, image.z), -1) + 1,
            };
            const next = [...images, layer];
            persistAssembly(id, next);
            set({ selectedAssemblyIds: [layer.id] });
            bumpRevision();
         },
         moveAssemblyImage: (id, x, y) => patchAssemblyImage(id, { x, y }),
         scaleAssemblyImage: (id, scale) => patchAssemblyImage(id, { scale: Math.max(MIN_ASSEMBLY_SCALE, scale) }),
         commitAssembly: () => {
            const nodeId = get().nav.currentNodeId;
            const images = get().map?.assembly?.images;
            if (nodeId && images) persistAssembly(nodeId, images);
         },
         restackAssemblyImage: (id, to) => {
            const nodeId = get().nav.currentNodeId;
            const images = get().map?.assembly?.images;
            if (!nodeId || !images) return;
            const zs = images.map((image) => image.z);
            const z = to === 'front' ? Math.max(...zs) + 1 : Math.min(...zs) - 1;
            const next = images.map((image) => (image.id === id ? { ...image, z } : image));
            persistAssembly(nodeId, next);
            bumpRevision();
         },
         removeAssemblyImage: (id) => {
            const nodeId = get().nav.currentNodeId;
            const images = get().map?.assembly?.images;
            if (!nodeId || !images) return;
            persistAssembly(nodeId, images.filter((image) => image.id !== id));
            set((state) => ({ selectedAssemblyIds: state.selectedAssemblyIds.filter((selected) => selected !== id) }));
            bumpRevision();
         },
         alignAssemblyImages: (edge) => {
            const nodeId = get().nav.currentNodeId;
            const images = get().map?.assembly?.images;
            const selected = get().selectedAssemblyIds;
            if (!nodeId || !images || selected.length < 2) return;
            const rects = Object.fromEntries(images.filter((image) => selected.includes(image.id)).map((image) => [image.id, { x: image.x, y: image.y, width: image.dims.width * image.scale, height: image.dims.height * image.scale }]));
            const positions = alignPositions(rects, edge);
            persistAssembly(nodeId, images.map((image) => (positions[image.id] ? { ...image, ...positions[image.id] } : image)));
            bumpRevision();
         },
         distributeAssemblyImages: (axis) => {
            const nodeId = get().nav.currentNodeId;
            const images = get().map?.assembly?.images;
            const selected = get().selectedAssemblyIds;
            if (!nodeId || !images || selected.length < 3) return;
            const rects = Object.fromEntries(images.filter((image) => selected.includes(image.id)).map((image) => [image.id, { x: image.x, y: image.y, width: image.dims.width * image.scale, height: image.dims.height * image.scale }]));
            const positions = distributePositions(rects, axis);
            persistAssembly(nodeId, images.map((image) => (positions[image.id] ? { ...image, ...positions[image.id] } : image)));
            bumpRevision();
         },
         selectAssemblyImage: (id, additive) => {
            if (id === null) return set({ selectedAssemblyIds: [] });
            set((state) => {
               if (!additive) return { selectedAssemblyIds: [id] };
               return { selectedAssemblyIds: state.selectedAssemblyIds.includes(id) ? state.selectedAssemblyIds.filter((selected) => selected !== id) : [...state.selectedAssemblyIds, id] };
            });
         },
         bakeAssembly: async () => {
            const id = get().nav.currentNodeId;
            const images = get().map?.assembly?.images;
            if (!id || !images || images.length === 0) return;
            cancelActiveTiler(); // the bake supersedes any in-flight generation
            set({ importing: true, tiling: null });
            try {
               const blob = await compositeAssembly(images, getMapBlob);
               const decoded = await decodeMapImage(blob);
               await importDecodedOntoNode(id, decoded);
               if (get().nav.currentNodeId === id) set({ tool: 'select', selectedAssemblyIds: [] });
            } finally {
               set({ importing: false });
            }
         },
         setScale: async (nodeId, scale) => {
            // Direct persist, then mirror onto the in-memory node if it is still the displayed one. Never undoable.
            await setMapScale(nodeId, scale);
            set((state) => (state.map && state.map.id === nodeId ? { map: { ...state.map, scale: scale ?? undefined } } : {}));
            bumpRevision();
         },
         rename: async (name) => {
            const id = get().nav.currentNodeId;
            if (!id) return;
            await renameMap(id, name);
            // A child node's name IS its parent region's label; sync the region so entering it again shows this name.
            if (get().map?.parentMapId) {
               const region = await getRegionByChild(id);
               if (region) await updateRegion(region.id, { label: name });
            }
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
         setLiveZoom: (zoom) => { if (get().liveZoom !== zoom) set({ liveZoom: zoom }); },
         requestFit: () => set((state) => ({ fitNonce: state.fitNonce + 1 })),
         centerOn: (x, y) => set((state) => ({ centerNonce: state.centerNonce + 1, centerTarget: { x, y } })),
      },
   };
});

/** Selector for the map action bag (stable reference). */
export const useMapActions = () => useMapStore((state) => state.actions);

/** The active map tab's root id, reactive - drives the workspace surface switch. */
export const useActiveMapId = (): string | null => useMapStore((state) => state.activeMapId);
