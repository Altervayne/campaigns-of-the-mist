// -- Library Imports --
import { create } from 'zustand';
import cuid from 'cuid';

// -- Map Data Layer Imports --
import { getMap, renameMap, setMapChromeScale, setMapImage, setMapScale, setMapTilesetStatus, setMapViewLocked, updateAssembly, updateViewport, waitForMapWrites } from '@/lib/maps/mapRepository';
import { getMapBlob } from '@/lib/maps/getMapBlob';
import { storeMapAsset } from '@/lib/maps/mapAssetRepository';
import { compositeAssembly } from '@/lib/maps/mapAssemblyComposite';
import { assemblyBounds } from '@/lib/maps/mapAssembly';
import { DEFAULT_PATH_LINE_STYLE, DEFAULT_PATH_SMOOTHNESS, DEFAULT_PATH_WIDTH, normalizePath } from '@/lib/maps/mapPath';
import { clearVertexHandle, insertHandle, insertVertexAtSegment, insertVertexAtSegmentClosed, moveVertex, removeHandle, removeVertex, setVertexHandle, vertexCount } from '@/lib/maps/mapPathEdit';
import { alignPositions, distributePositions, type AlignEdge, type DistributeAxis } from '@/lib/board/boardAlign';
import { createRegionWithChild, getRegionByChild, listRegions, updateRegion } from '@/lib/maps/mapRegionRepository';
import { DEFAULT_REGULAR_SIDES, clampRegularSides, regionShapeFromBounds } from '@/lib/maps/regionAuthoring';
import { countQuickPinsByLegendKey, createPoi, createQuickPin, listPins } from '@/lib/maps/mapPinRepository';
import { collectSubtreeMapIds, isMapSubtreeEmpty, snapshotRegionSubtree } from '@/lib/maps/mapCascade';
import { extractRegionSubmap, linkMapToRegion } from '@/lib/maps/mapExtractLink';
import { convertLinkToOwned, isLinkBroken } from '@/lib/maps/mapBrokenLink';
import { syncMapItemName } from '@/lib/maps/mapDrawerItem';
import { notifyRegionDeleted } from '@/lib/maps/regionDeleteToast';
import { addOrFocus, moveToFront, remove as removeOpenPlace, type OpenPlace, type OpenPlaceKind } from '@/lib/maps/mapOpenPlaces';
import type { SnapTarget } from '@/lib/maps/mapSnap';
import { decodeMapImage } from '@/lib/maps/importMapImage';
import { buildTileset, isOversized } from '@/lib/maps/mapTiling';
import { getCachedBaseBlob, getCachedBaseBitmap } from '@/lib/maps/mapBaseTextureCache';
import { chromeScaleFor } from '@/lib/maps/chromeScale';
import { startTileGeneration, type TileGenerationHandle } from '@/lib/maps/mapTileGeneration';
import { touchMapTileAccess } from '@/lib/maps/mapTileRepository';
import { EMPTY_NAV, ascendTo, descend, displayedRootId, parentIndex, renameTrailNode, type MapNavState, type TrailNode } from '@/lib/maps/mapNavigation';
import { createNodeFieldCommand, createRegionRowCommand, createPinRowCommand, createAddPinCommand, createAddRegionCommand, createDeletePinCommand, createDeleteRegionCommand, createDeleteQuickPinTypeCommand, createPromotePinCommand, type RegionChildRename } from '@/lib/maps/mapCommands';
import { createCommandEngine, type Command, type CommandEngine } from '@/lib/history/commandEngine';
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Utils Imports --
import { createWriteTracker } from '@/lib/save/writeTracker';

// -- Type Imports --
import type { AssemblyImage, MapDims, MapMeasurement, MapNode, MapPath, MapPathHandle, MapPin, MapPoi, MapQuickPin, MapRegion, MapRegionBounds, MapScale, MapTileset, QuickPinType, RegionShape, RegionTransform } from '@/lib/types/map';
import type { Viewport } from '@/lib/types/board';
import type { WriteTracker } from '@/lib/save/writeTracker';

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

/** The shape the region tool draws: a box-dragged rect / ellipse / regular polygon, or a click-authored freeform polygon / closed curve. */
export type RegionKind = 'rect' | 'ellipse' | 'regularPolygon' | 'polygon' | 'path';

/** Canonical region-shape order: the toolbar's sub-toggle order and the hotkey-repeat cycle order. */
export const REGION_KIND_ORDER: readonly RegionKind[] = ['rect', 'ellipse', 'regularPolygon', 'polygon', 'path'];

/** The measurement the measure tool draws: a two-point ruler or a center + edge compass. */
export type MeasureKind = 'ruler' | 'compass';

/** Canonical measurement-kind order: the toolbar's sub-toggle order and the hotkey-repeat cycle order. */
export const MEASURE_KIND_ORDER: readonly MeasureKind[] = ['ruler', 'compass'];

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

/*
 * A frozen snapshot of the level being left, rendered as an opaque cover over the loading surface so a
 * descent/ascent cross-dissolves instead of blanking. Holds the outgoing BASE image (already-decoded pixels
 * when on hand, else an object-URL off the decoded blob) AND its markup (regions + pins) at the on-screen
 * transform, so the whole outgoing level dissolves out with no markup pop. All static: the cover renders it
 * inert, never re-reading the store.
 * Present only while a motion transition runs; never captured under reduced motion, or on a jump/reveal.
 */
export interface PreviousLevel {
   /** Object-URL of the outgoing base texture, revoked when the transition clears. The cover's fallback source. */
   url: string;
   /** Already-decoded pixels of the outgoing base, painted into the cover canvas in-frame, or `null` (use `url`). */
   bitmap: ImageBitmap | null;
   /** Source dimensions the frozen `<img>` is sized to (matches the live image layer). */
   dims: { width: number; height: number };
   /** The outgoing camera, so the frozen frame sits exactly where the level was on screen. */
   viewport: Viewport;
   /** `enter` descends, `back` ascends (mirrors the fly-in direction). */
   kind: 'enter' | 'back';
   /** The outgoing node's regions, frozen for a static (inert) redraw over the base. */
   regions: MapRegion[];
   /** The outgoing node's pins, frozen for a static (inert) redraw over the base. */
   pins: MapPin[];
   /** The outgoing lineage's quick-pin legend, so frozen stamps keep their type styling. */
   legend: QuickPinType[];
   /** Ids of the outgoing broken-link regions, so frozen pills keep the dead treatment. */
   brokenLinkRegionIds: string[];
   /** The outgoing on-screen chrome size factor (pills/pins), so frozen chrome matches the live layer. */
   chromeScale: number;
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
   /** Ids of displayed link regions whose target no longer resolves (drives the broken affordance). Recomputed on load. */
   brokenLinkRegionIds: string[];
   /** Ids of displayed OWNED regions whose child holds content (Extract is offered only for these). Recomputed on load. */
   extractableRegionIds: string[];
   /** A pending Extract/Link flow the coordinator renders (from the menu, the detail window, or the palette), or `null`. */
   regionOpRequest: { op: 'extract' | 'link'; regionId: string } | null;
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
   /** The open place detail windows (POIs / regions), front-most last. Ephemeral, never persisted. */
   openPlaces: OpenPlace[];
   /** The selected assembly layer ids (multi-select for align/distribute), empty when none. Assemble mode only. */
   selectedAssemblyIds: string[];
   /** The toolbar swatch's armed colour: new POIs/regions adopt it, and it mirrors a selection's colour. */
   activeColor: string | undefined;
   /** The displayed map's quick-pin legend (loaded from its lineage root, shared across every node of that tree). */
   legend: QuickPinType[];
   /** The displayed map's view-lock mode (loaded from its lineage root, shared across its tree): true = locked View, false/absent = Edit. */
   viewLocked: boolean;
   /** Legend keys the user has DIMMED (an ephemeral filter; dim or hide per {@link legendVisibilityMode}). */
   dimmedLegendKeys: string[];
   /** Tag ids the user has HIDDEN from the legend (POIs/regions carrying any of them are filtered, via the `mapLocation` join). Ephemeral, never persisted; survives descent within a tab (tags are a tree-wide library) but resets on a tab-root change. */
   hiddenTagIds: string[];
   /** How the WHOLE legend renders filtered items (both dimmed types and hidden tags): fade-but-keep-usable, or omit entirely. */
   legendVisibilityMode: 'dim' | 'hide';
   /** The legend type the quick tool stamps, or `null`. Set by the picker, kept armed for rapid stamping. */
   armedLegendKey: string | null;
   /** Load state of {@link map}. */
   status: MapStatus;
   /** Whether the current node's stack can undo (mirrors the active engine, false unless the node is ready). */
   canUndo: boolean;
   /** Whether the current node's stack can redo (mirrors the active engine, false unless the node is ready). */
   canRedo: boolean;
   /** The active authoring tool. */
   tool: MapTool;
   /** The shape the region tool draws (rect | ellipse | regularPolygon | polygon | path). */
   regionKind: RegionKind;
   /** The side count a freshly drawn regular polygon takes (clamped on write). */
   regularSides: number;
   /** The measurement the measure tool draws (ruler | compass). */
   measureKind: MeasureKind;
   /** Whether the measurements layer is shown (session-level view state, never persisted). */
   measurementsVisible: boolean;
   /** The live snap target caught during a drawing/editing gesture (drives the on-map marker), or `null`. Ephemeral. */
   snapIndicator: SnapTarget | null;
   /** A running node transition (fly-in / settle), or `null`. */
   transition: MapTransition | null;
   /** The frozen outgoing level covering the surface during a motion transition, or `null`. */
   previousLevel: PreviousLevel | null;
   /** True once the INCOMING base texture has decoded; the cover reads it to start its dissolve. Reset on each node swap. */
   textureReady: boolean;
   /** Live camera zoom of the resident surface, published for the chrome toolbar's readout (1 = 100%). */
   liveZoom: number;
   /** Bumped by the toolbar's Fit control; the surface watches it and re-frames (a one-way request signal). */
   fitNonce: number;
   /** Bumped by the toolbar's zoom readout; the surface watches it and resets zoom to 100%, keeping the view center (a one-way request signal). */
   resetZoomNonce: number;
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
      /**
       * Re-loads the active tab's tree from persisted truth, resetting the descent to the root. For an external
       * rewrite of the open map (update-from-file), where the displayed descendant may have been re-id'd away.
       * Bypasses `point`'s same-id early-return. A no-op when no map is active.
       */
      reloadActiveMap: () => void;
      /** Evicts a tab's captured descent memory (on tab close), so a reopened tab starts at the root, not a stale trail. */
      forgetMapNav: (rootId: string) => void;
      /** Descends into `region`'s child node within the same tab, running the fly-in from `fromRect`. */
      enterRegion: (region: MapRegion, fromRect?: ScreenRect) => void;
      /** Ascends (or descends) to the trail entry at `index`, restoring that node's saved viewport. */
      goToTrailNode: (index: number) => void;
      /** Ascends one level (breadcrumb up / Esc). A no-op at the root. */
      goUp: () => void;
      /**
       * Deep-link jump: sets the descent to `trail` (root -> node) without a fly-in and reveals `pin` (a POI)
       * once the node loads. Not undoable, mutates no map data. The tab must already be pointed at the trail's
       * root (the portal open focuses it first). A missing pin no-ops the reveal.
       */
      revealNode: (trail: TrailNode[], pin?: string) => Promise<void>;
      /** Ends the transition with `runId` (clearing the frozen cover), called once its cross-dissolve settles. */
      endTransition: (runId: number) => void;
      /** Lifts the incoming base texture's decode state into the store, gating the cover's dissolve. */
      setTextureReady: (ready: boolean) => void;
      /** Sets the active authoring tool. */
      setTool: (tool: MapTool) => void;
      /** Sets the shape the region tool draws (rect | ellipse | regularPolygon | polygon | path). */
      setRegionKind: (kind: RegionKind) => void;
      /** Sets the side count a freshly drawn regular polygon takes (clamped on write). */
      setRegularSides: (sides: number) => void;
      /** Sets the measurement the measure tool draws (ruler | compass). */
      setMeasureKind: (kind: MeasureKind) => void;
      /** Creates an empty child map + a region on the current node from an explicit shape + transform, then opens its detail in edit. */
      createRegionShape: (shape: RegionShape, transform: RegionTransform) => Promise<void>;
      /** Creates a region from a drawn `bounds` bbox, adopting the armed shape kind + side count. */
      createRegion: (bounds: MapRegionBounds) => Promise<void>;
      /** Deletes a region and its whole child subtree (+ its tag assignments), then refreshes regions. */
      deleteRegion: (regionId: string) => Promise<void>;
      /** Patches a region's detail fields (name/description/cover/colour/texture/scale), then persists. */
      updateRegionDetail: (id: string, patch: Partial<Pick<MapRegion, 'label' | 'body' | 'coverAssetHash' | 'color' | 'texture' | 'textureScale'>>) => Promise<void>;
      /** In-memory-only texture-scale preview for a live slider drag; persist via updateRegionDetail on release. */
      previewRegionTextureScale: (id: string, scale: number) => void;
      /** Moves a region to world (x, y): optimistic in-memory update + best-effort persist (mirrors movePin). */
      moveRegion: (id: string, x: number, y: number) => void;
      /** Optimistic in-memory set of a region's whole transform (gizmo scale/rotate drag); persist on release via {@link commitRegionTransform}. */
      previewRegionTransform: (id: string, transform: RegionTransform) => void;
      /** Persists a gizmo drag as ONE undoable region-transform command (built from the pre-drag snapshot). */
      commitRegionTransform: (id: string) => void;
      /** Optimistic in-memory move of a path region's vertex to LOCAL (x, y); persist on release via {@link commitRegionShape}. */
      moveRegionVertex: (id: string, index: number, x: number, y: number) => void;
      /** Optimistic in-memory set of a path region's vertex manual tangent (LOCAL offsets); persist on release via {@link commitRegionShape}. */
      setRegionVertexHandle: (id: string, index: number, handle: MapPathHandle) => void;
      /** Persists a path region's vertex/tangent drag as ONE undoable shape command (built from the pre-gesture snapshot). */
      commitRegionShape: (id: string) => void;
      /** Inserts a vertex into a path region's closed-ring segment `segIndex` at LOCAL (x, y), persists, makes it active. */
      insertRegionVertex: (id: string, segIndex: number, x: number, y: number) => void;
      /** Deletes a path region's vertex, persisting; a no-op at the three-vertex floor (a closed area). Clears the active vertex. */
      removeRegionVertex: (id: string, index: number) => void;
      /** Clears a path region's vertex manual tangent back to auto, persisting; a no-op when it is already auto. */
      clearRegionVertexHandle: (id: string, index: number) => void;
      /** Opens (or brings to front) the detail window for region `id`, and selects it. A `null` id is a no-op. */
      openRegion: (id: string | null) => void;
      /** Selects `regionId` and opens an Extract/Link flow for it (the coordinator renders the dialog/picker). */
      requestRegionOp: (op: 'extract' | 'link', regionId: string) => void;
      /** Dismisses a pending Extract/Link flow. */
      clearRegionOp: () => void;
      /**
       * Promotes an owned region's child subtree to a standalone map named `name` in `parentFolderId`, then repoints
       * the region to it as a link. Refreshes the displayed node; returns the new root id and a reversal closure.
       */
      extractRegion: (regionId: string, name: string, parentFolderId: string | null) => Promise<{ newRootId: string; undo: () => Promise<void> } | null>;
      /**
       * Points a region at the standalone map `targetMapId`. A non-empty owned child is reaped only with `confirmReap`
       * (the caller gates on the confirm). Refreshes the displayed node; returns whether content was reaped and a reversal.
       */
      linkRegion: (regionId: string, targetMapId: string, confirmReap: boolean) => Promise<{ reapedNonEmpty: boolean; undo: () => Promise<void> } | null>;
      /** Converts a link region back to a fresh empty owned area (Unlink / broken-link Convert). Refreshes the node. */
      convertRegionLink: (regionId: string) => Promise<void>;
      /** Places a POI at (x, y) on the current node, selects it, and opens its detail window for editing. */
      placePoi: (x: number, y: number) => Promise<void>;
      /** Moves a pin to (x, y): optimistic in-memory update + debounced-free persist. */
      movePin: (id: string, x: number, y: number) => void;
      /** Patches a POI's editable fields (name/icon/color/target/body/cover), then persists. */
      updatePoi: (id: string, patch: Partial<Pick<MapPoi, 'name' | 'icon' | 'color' | 'target' | 'body' | 'coverAssetHash'>>) => Promise<void>;
      /** Deletes a pin and (for a POI) its tag assignments, then refreshes pins. */
      deletePin: (id: string) => Promise<void>;
      /** Promotes a quick stamp to a POI at the same spot (snapshotting the legend type's icon+colour), selects it, and opens its detail for naming. One undoable step. */
      promoteQuickPin: (id: string) => Promise<void>;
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
      updatePath: (id: string, patch: Partial<Pick<MapPath, 'color' | 'smoothness' | 'lineStyle' | 'width' | 'label' | 'showLength'>>) => Promise<void>;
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
      /** Optimistic in-memory set of a vertex's manual tangent (converts it from auto); persist on release via {@link commitPaths}. */
      setPathVertexHandle: (id: string, index: number, handle: MapPathHandle) => void;
      /** Clears one vertex's manual tangent back to auto, persisting; a no-op when it is already auto. */
      clearPathVertexHandle: (id: string, index: number) => Promise<void>;
      /** Clears every manual tangent on a path (back to pure smoothness), persisting; a no-op when it has none. */
      clearPathHandles: (id: string) => Promise<void>;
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
      /** Toggles the current node's "scale chrome with zoom" display preference. A non-undoable direct write. */
      toggleChromeScale: () => Promise<void>;
      /** Sets the tab's mode, persisting on the tree root. A non-undoable view preference; View forces the select tool and drops authoring-only ephemerals. */
      setMapMode: (mode: 'view' | 'edit') => Promise<void>;
      /** Flips the tab's mode between View and Edit (mirrors {@link setMapMode}). */
      toggleMapMode: () => void;
      /** Publishes (or clears with `null`) the live snap marker's target. Ephemeral, never persisted. */
      setSnapIndicator: (value: SnapTarget | null) => void;
      /** Opens (or brings to front) the detail window for POI `id`, and selects it. A `null` id is a no-op. */
      openPoi: (id: string | null) => void;
      /** Closes the detail window for `kind`+`id` (leaves any others open). */
      closePlace: (kind: OpenPlaceKind, id: string) => void;
      /** Closes every open detail window. */
      closeAllPlaces: () => void;
      /** Brings the detail window for `kind`+`id` to the front, reselecting its element. */
      focusPlace: (kind: OpenPlaceKind, id: string) => void;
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
      /** Toggles a legend key's DIMMED filter state (rendered per {@link legendVisibilityMode}). */
      toggleLegendDim: (key: string) => void;
      /** Clears the dimmed-legend filter (shows every type at full strength). */
      clearLegendDim: () => void;
      /** Toggles a tag id's HIDDEN state (its POIs/regions become filtered). */
      toggleTagHidden: (tagId: string) => void;
      /** Spotlights one tag: hides every OTHER in-use tag, showing only this one. Re-soloing restores all. */
      soloTag: (tagId: string, inUseTagIds: string[]) => void;
      /** Clears the hidden-tag filter (shows every place). */
      clearHiddenTags: () => void;
      /** Sets how the whole legend renders filtered items (dim / hide). */
      setLegendVisibilityMode: (mode: 'dim' | 'hide') => void;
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
      /**
       * Persists the pending camera when the tab of `rootId` is active, then resolves once every edit made under
       * that tab has settled. An edit of several writes counts as one. Resolves to `false` when one failed, or
       * when an earlier one did since the tab was last loaded. Never rejects. Image imports, map linking and tile
       * generation are not waited for.
       */
      flush: (rootId: string) => Promise<boolean>;
      /** Publishes the surface's live zoom for the toolbar readout. */
      setLiveZoom: (zoom: number) => void;
      /** Requests a fit-to-view on the resident surface (from the toolbar's Fit control). */
      requestFit: () => void;
      /** Requests a zoom reset to 100% on the resident surface, keeping the view center (from the toolbar's zoom readout). */
      requestResetZoom: () => void;
      /** Requests a recenter of the resident surface onto world (x, y) (from the minimap). */
      centerOn: (x: number, y: number) => void;
      /** Reverts the current node's most recent reversible command, then resyncs the displayed node (ready-gated). */
      undo: () => Promise<void>;
      /** Re-runs the current node's most recently undone command, then resyncs the displayed node (ready-gated). */
      redo: () => Promise<void>;
   };
}

/*
 * Per-NODE undo stacks over the shared command engine, keyed by node id. The map store is a reused singleton,
 * so a stack is created lazily on first visit and `mapActiveEngine` points at the current node's stack,
 * swapped synchronously on every nav. The whole map is discarded when the tab's ROOT changes (or the tab
 * closes), so a reused singleton never carries one map's history into another. Ctrl+Z and the palette read
 * the engine on demand; the sidebar buttons read reactive `canUndo`/`canRedo`, mirrored from the active
 * engine (and gated on `status === 'ready'`) through `setActiveEngine` + `syncUndoRedo`.
 */
const mapStacksByNode = new Map<string, CommandEngine>();
let mapActiveEngine: CommandEngine | null = null;
let unsubscribeActiveEngine: (() => void) | null = null;

/** Recomputes reactive `canUndo`/`canRedo` from the active engine, false unless a node is fully loaded. */
function syncUndoRedo(): void {
   const ready = useMapStore.getState().status === 'ready' && mapActiveEngine !== null;
   const canUndo = ready && mapActiveEngine!.canUndo();
   const canRedo = ready && mapActiveEngine!.canRedo();
   const state = useMapStore.getState();
   if (state.canUndo !== canUndo || state.canRedo !== canRedo) useMapStore.setState({ canUndo, canRedo });
}

/** Points the active engine at `engine`, re-pointing the reactive subscription and recomputing availability. */
function setActiveEngine(engine: CommandEngine | null): void {
   if (engine !== mapActiveEngine) {
      unsubscribeActiveEngine?.();
      unsubscribeActiveEngine = engine ? engine.subscribe(syncUndoRedo) : null;
      mapActiveEngine = engine;
   }
   syncUndoRedo();
}

/** The stack for `nodeId`, created empty on first visit. */
function engineForNode(nodeId: string): CommandEngine {
   let engine = mapStacksByNode.get(nodeId);
   if (!engine) {
      engine = createCommandEngine({ undoLimit: 200 });
      mapStacksByNode.set(nodeId, engine);
   }
   return engine;
}

/** Discards every node's stack (on root change / tab close), so the reused singleton starts clean. */
function clearMapEngines(): void {
   mapStacksByNode.clear();
   setActiveEngine(null);
}

/** Marks the map as the most recently modified store, so Ctrl/Cmd+Z routes here. */
function markMapModified(): void {
   useAppGeneralStateStore.getState().actions.setLastModifiedStore('map');
}

/**
 * The current node's stack for undo routing, or `null` unless a node is fully loaded. Nav swaps the stack
 * synchronously but `loadNode` is async, so gating on `ready` keeps undo from firing against a node whose
 * rows have not landed yet. Non-reactive: the router reads it on a keypress / palette open.
 */
export function activeEngineForRouting(): CommandEngine | null {
   return useMapStore.getState().status === 'ready' ? mapActiveEngine : null;
}

export const useMapStore = create<MapStoreState>()((set, get) => {
   // In-session per-node camera cache: freshest viewport for instant ascend-restore, kept out of store
   // state so per-frame pan never triggers a render. Cleared when the tab's root changes.
   let viewportCache: Record<string, Viewport> = {};
   // In-session per-lineage-root legend + view-lock cache, applied SYNCHRONOUSLY when a descent crosses into
   // another lineage so the edit gate never flashes the wrong mode for a frame. `loadedLineageRoot` is the root
   // whose settings are currently in the store, so a within-lineage move can skip the reload. Both cleared with
   // the viewport cache on a tab-root change.
   let legendCache: Record<string, { legend: QuickPinType[]; viewLocked: boolean }> = {};
   let loadedLineageRoot: string | null = null;
   // Per-tab-root descent memory, keyed by tab-root id: the full cross-lineage nav trail of a tab captured on
   // switch-away, so returning to that tab restores the deep node instead of re-initializing at the root. Unlike
   // the caches above it must SURVIVE `point()`'s reset (that reset is scoped to the resident node), so it is
   // never cleared there; entries are evicted by `forgetMapNav` on tab close and on a to-root reload.
   const navTrailCache: Record<string, MapNavState> = {};
   // Pending viewport save, held so a park/unmount/descent can flush it before the marker moves.
   let pendingViewport: { mapId: string; viewport: Viewport } | null = null;
   let viewportTimer: ReturnType<typeof setTimeout> | null = null;
   // Monotonic tokens: `navRunId` guards async node loads; `transitionCounter` mints transition run ids.
   let navRunId = 0;
   let transitionCounter = 0;

   // The edits under way and the failures of each tab, keyed by tab-root id. Kept past a switch away, so an edit
   // still settling then is not missed; reset when the tab loads again.
   const writesByTab: Record<string, WriteTracker> = {};
   const tabWrites = (rootId: string): WriteTracker => (writesByTab[rootId] ??= createWriteTracker());
   const activeWrites = (): WriteTracker => tabWrites(get().activeMapId ?? '');
   /** Wraps an action that writes outside a command, or before one, so each call counts as one edit. */
   const tracked = <A extends unknown[], R>(action: (...args: A) => Promise<R>) => (...args: A): Promise<R> => activeWrites().track(action(...args));

   /**
    * Persists the pending viewport now (best-effort), clearing the timer. A camera that fails to save goes back in
    * the slot for the next flush, unless a newer one is there.
    */
   const flushPendingViewport = (): void => {
      if (viewportTimer) {
         clearTimeout(viewportTimer);
         viewportTimer = null;
      }
      const pending = pendingViewport;
      pendingViewport = null;
      if (pending) {
         void activeWrites().track(updateViewport(pending.mapId, pending.viewport), `viewport:${pending.mapId}`).catch((error) => {
            console.error('Map viewport save failed:', error);
            pendingViewport ??= pending;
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

   /**
    * Regenerates a node's full-res tiles on load when they are missing: a `pending` tileset whose generation
    * was interrupted, or an `evicted` one whose tiles were dropped under storage pressure. Same relaunch path
    * either way - `storeMapTile` dedups the surviving overview and re-stores only the missing tiles, and
    * `launchTiling` flips the status back to `ready` on completion. Best-effort.
    */
   const resumeTilingIfNeeded = async (node: MapNode): Promise<void> => {
      if (!node.imageAssetHash || !node.dims) return;
      if (node.tileset?.status !== 'pending' && node.tileset?.status !== 'evicted') return;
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
      void refreshRegionLinkStates(nodeId);
      void resumeTilingIfNeeded(node);
      // Record LRU recency so the eviction cache evicts the least-recently-viewed tiled maps first.
      if (node.tileset && node.imageAssetHash) void touchMapTileAccess(node.imageAssetHash);
   };

   /**
    * Loads a lineage's tree-wide settings (quick-pin legend + view-lock mode) into the store from its root node.
    * Both live on the root only but are shared across that tree, so a within-lineage descent/ascent keeps them and
    * only a crossing into another lineage reloads. The cache applies synchronously first (no flicker on the edit
    * gate), then the async read refreshes. Guarded by `runId` + the live displayed root so a superseding move never
    * adopts stale settings.
    */
   const loadLineageSettings = async (rootId: string, runId: number): Promise<void> => {
      const cached = legendCache[rootId];
      if (cached) set({ legend: cached.legend, viewLocked: cached.viewLocked });
      const root = await getMap(rootId);
      if (runId !== navRunId || displayedRootId(get().nav) !== rootId) return;
      const legend = root?.legend ?? [];
      const viewLocked = root?.viewLocked ?? false;
      legendCache[rootId] = { legend, viewLocked };
      loadedLineageRoot = rootId;
      set({ legend, viewLocked });
   };

   /**
    * Restores a tab's captured descent on return: walks the cached trail, truncates it at the first hop whose
    * node is gone (a middle hop can vanish if a linked map was deleted while away), then loads the deepest
    * surviving node + its lineage settings. Never blank-surfaces a missing deep node - it settles on the nearest
    * surviving ancestor (root if none survive). Guarded by `runId` so an A->B->A switch cannot render a stale node.
    */
   const restoreNavTrail = async (rootId: string, cached: MapNavState, runId: number): Promise<void> => {
      let cut = cached.trail.length;
      for (let i = 0; i < cached.trail.length; i += 1) {
         const node = await getMap(cached.trail[i].id);
         if (runId !== navRunId) return; // superseded mid-validation
         if (!node) { cut = i; break; }
      }
      // Keep the root even when it too is missing: loadNode then degrades to the empty surface, as elsewhere.
      const surviving = cut > 0 ? cached.trail.slice(0, cut) : cached.trail.slice(0, 1);
      const nav: MapNavState = { trail: surviving, currentNodeId: surviving[surviving.length - 1].id };
      // A truncation changes the displayed node: re-point the trail, engine, and cached memory before loading.
      if (surviving.length !== cached.trail.length) {
         setActiveEngine(engineForNode(nav.currentNodeId!));
         set({ nav });
         navTrailCache[rootId] = nav;
      }
      await loadNode(nav.currentNodeId!, runId);
      const lineageRoot = displayedRootId(nav);
      if (lineageRoot) await loadLineageSettings(lineageRoot, runId);
   };

   /** Begins a node transition, returning its run id (the fly-in controller ends it). */
   const beginTransition = (kind: MapTransition['kind'], fromRect: ScreenRect | null): number => {
      const runId = ++transitionCounter;
      set({ transition: { runId, kind, fromRect } });
      return runId;
   };

   /** Whether the OS asks for reduced motion; the cross-fade cover is skipped when it does. */
   const prefersReducedMotion = (): boolean =>
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
         ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
         : false;

   /** Revokes the frozen cover's object-URL and drops it (a no-op when none is held). */
   const clearPreviousLevel = (): void => {
      const prev = get().previousLevel;
      if (!prev) return;
      URL.revokeObjectURL(prev.url);
      set({ previousLevel: null });
   };

   /*
    * Freezes the level being left as a cover for the cross-dissolve: reads the outgoing node's base image +
    * on-screen camera, taking the decoded bitmap on hand (for an in-frame canvas paint) and minting an
    * object-URL off the blob (the cover's fallback source). Skipped under reduced motion, or when there is no
    * image / no cached blob (fall back to the plain swap rather than re-fetch and blank). Call RIGHT BEFORE the
    * node swap, after the outgoing camera is flushed.
    */
   const capturePreviousLevel = (kind: PreviousLevel['kind']): void => {
      if (prefersReducedMotion()) return;
      const outgoing = get().map;
      if (!outgoing || !outgoing.imageAssetHash || !outgoing.dims) return;
      const blob = getCachedBaseBlob(outgoing.imageAssetHash, !!outgoing.tileset);
      if (!blob) return;
      // The decoded bitmap, when on hand, lets the cover paint the frozen base in-frame; else it falls back to
      // the object-URL <img>, which re-decodes (today's behavior) rather than blanking.
      const bitmap = getCachedBaseBitmap(outgoing.imageAssetHash, !!outgoing.tileset);
      const viewport = viewportCache[outgoing.id] ?? outgoing.viewport ?? { x: 0, y: 0, zoom: 1 };
      // Snapshot the markup NOW, before the swap clears it: the store arrays are immutable (replaced, never
      // mutated), so the captured refs stay the outgoing level's own regions/pins/legend.
      const { regions, pins, legend, brokenLinkRegionIds } = get();
      set({
         previousLevel: {
            url: URL.createObjectURL(blob),
            bitmap,
            dims: { width: outgoing.dims.width, height: outgoing.dims.height },
            viewport,
            kind,
            regions,
            pins,
            legend,
            brokenLinkRegionIds,
            chromeScale: chromeScaleFor(outgoing.chromeScalesWithZoom, viewport.zoom),
         },
      });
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

   /** Backfills a freshly-loaded node's stored paths to the current model (a no-op when it has none). */
   const withNormalizedPaths = (node: MapNode): MapNode => (node.paths ? { ...node, paths: node.paths.map(normalizePath) } : node);

   /** Applies an aligned handle list to a path, dropping the field entirely when the list is gone (all-auto). */
   const withPathHandles = (path: MapPath, handles: (MapPathHandle | null)[] | undefined): MapPath => {
      if (handles) return { ...path, handles };
      const { handles: _dropped, ...rest } = path;
      return rest;
   };

   /** Applies an aligned handle list to a path region's shape, dropping the field entirely when the list is gone. */
   const withRegionPathHandles = (shape: Extract<RegionShape, { kind: 'path' }>, handles: (MapPathHandle | null)[] | undefined): RegionShape => {
      if (handles) return { ...shape, handles };
      const { handles: _dropped, ...rest } = shape;
      return rest;
   };

   /** Replaces one region's shape in memory (no persist), returning quietly when the region is gone. */
   const patchRegionShapeInMemory = (id: string, shape: RegionShape): void => {
      set((state) => ({ regions: state.regions.map((region) => (region.id === id ? { ...region, shape } : region)) }));
   };

   /** Fills the path-region shape drag's "before" slot on its FIRST in-memory mutation; the matching commit consumes it. */
   const captureRegionShapeBefore = (id: string, shape: RegionShape): void => {
      if (!regionShapeDragBefore || regionShapeDragBefore.id !== id) regionShapeDragBefore = { id, shape };
   };

   /** The selected path region, or `undefined` when the id is absent or its shape is not a path. */
   const pathRegion = (id: string): (MapRegion & { shape: Extract<RegionShape, { kind: 'path' }> }) | undefined => {
      const region = get().regions.find((entry) => entry.id === id);
      return region && region.shape.kind === 'path' ? (region as MapRegion & { shape: Extract<RegionShape, { kind: 'path' }> }) : undefined;
   };

   /** Updates one saved path in memory (no persist), returning quietly when the node/path is gone. */
   const patchPathInMemory = (id: string, patch: Partial<MapPath>): void => {
      set((state) => {
         const paths = state.map?.paths;
         if (!paths) return {};
         return { map: { ...state.map!, paths: paths.map((path) => (path.id === id ? { ...path, ...patch } : path)) } };
      });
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

   // Per-gesture "before" snapshots for the whole-array node fields, filled by the FIRST in-memory mutation
   // of a drag/slider and consumed by the matching commit (release), so one gesture makes exactly one undo
   // step. Closure vars (like `pendingViewport`), not store state - per-frame moves never render through them.
   let pathsDragBefore: MapPath[] | null = null;
   let measurementsDragBefore: MapMeasurement[] | null = null;
   let assemblyDragBefore: AssemblyImage[] | null = null;
   // The region texture-scale slider previews in memory before the release persists; hold the pre-preview
   // value so the release's command reverts to where the slider STARTED, not to its previewed position.
   let regionTexturePreviewBefore: { id: string; textureScale: number | undefined } | null = null;
   // The region gizmo previews the whole transform in memory; hold the pre-drag transform so the release's
   // command reverts to where the drag STARTED (one undo step per completed scale/rotate drag).
   let regionTransformDragBefore: { id: string; transform: RegionTransform } | null = null;
   // A path region's vertex/tangent drag previews the whole shape in memory; hold the pre-gesture shape so the
   // release's command reverts to where the drag STARTED (one undo step per completed vertex/tangent drag).
   let regionShapeDragBefore: { id: string; shape: RegionShape } | null = null;

   // A tail promise every command chains onto, so a burst runs strictly one at a time and can't interleave a
   // read-modify-write on the same node field (mirrors the board's mutation tail).
   let mutationTail: Promise<void> = Promise.resolve();

   /**
    * Runs a command through the current node's engine, serialized behind any in-flight mutation, then marks
    * the map modified and does the caller's targeted resync (unless `additive`, where the caller's optimistic
    * `set` is already authoritative). On failure it resyncs the displayed node to persisted truth and swallows
    * quietly (a best-effort surface, like the store's other persists).
    */
   const runMapMutation = (command: Command, opts: { resync?: () => Promise<void>; additive?: boolean } = {}): Promise<void> => {
      const engine = mapActiveEngine;
      if (!engine) return Promise.resolve();
      const writes = activeWrites();
      const run = mutationTail.then(async () => {
         try {
            await engine.execute(command);
         } catch (error) {
            console.error('Map command failed:', error);
            writes.fail();
            await resyncDisplayedNode();
            return;
         }
         markMapModified();
         bumpRevision();
         if (!opts.additive && opts.resync) await opts.resync();
      });
      mutationTail = run.catch(() => {});
      return writes.track(run);
   };

   /**
    * Reloads the whole displayed node from persisted truth after an undo/redo (which can revert any command
    * kind) or a failed command. Preserves the live in-memory viewport - undo/redo never touch the camera, so
    * the persisted (debounced) viewport could lag the surface. Also re-reads the tree-wide legend from root.
    */
   const resyncDisplayedNode = async (): Promise<void> => {
      const nodeId = get().nav.currentNodeId;
      const rootId = displayedRootId(get().nav);
      if (!nodeId) return;
      const [node, regions, pins] = await Promise.all([getMap(nodeId), listRegions(nodeId), listPins(nodeId)]);
      if (get().nav.currentNodeId !== nodeId) return;
      set((state) => ({
         map: node ? { ...withNormalizedPaths(node), viewport: state.map?.viewport ?? node.viewport } : state.map,
         regions,
         pins,
      }));
      void refreshRegionLinkStates(nodeId);
      if (rootId) {
         const root = await getMap(rootId);
         if (displayedRootId(get().nav) === rootId) {
            const legend = root?.legend ?? [];
            legendCache[rootId] = { legend, viewLocked: root?.viewLocked ?? false };
            set({ legend });
         }
      }
      bumpRevision();
   };

   /**
    * Resolves each displayed region's link state (a link's target may be gone; an owned child may hold content) and
    * publishes the two id sets that drive the region affordance + menu branching. Async reads per link/owned region,
    * so it runs after the node's regions are in the store; guarded by `nodeId` so a superseding load never applies.
    */
   const refreshRegionLinkStates = async (nodeId: string): Promise<void> => {
      const regions = get().regions;
      const broken: string[] = [];
      const extractable: string[] = [];
      for (const region of regions) {
         if (region.target.kind === 'link') {
            if (await isLinkBroken(region)) broken.push(region.id);
         } else if (!(await isMapSubtreeEmpty(region.target.childMapId))) {
            extractable.push(region.id);
         }
      }
      if (get().nav.currentNodeId !== nodeId) return;
      set({ brokenLinkRegionIds: broken, extractableRegionIds: extractable });
   };

   // Fill a drag/slider's "before" slot on its FIRST in-memory mutation; the matching commit consumes it.
   const capturePathsBefore = (): void => { if (pathsDragBefore === null) pathsDragBefore = get().map?.paths ?? []; };
   const captureMeasurementsBefore = (): void => { if (measurementsDragBefore === null) measurementsDragBefore = get().map?.measurements ?? []; };
   const captureAssemblyBefore = (): void => { if (assemblyDragBefore === null) assemblyDragBefore = get().map?.assembly?.images ?? []; };

   // Prune the hidden-tag set to the live library whenever tags change: a deleted tag's row vanishes from the
   // legend anyway, so drop its id too and keep the set clean. Cheap: writes only on a real deletion.
   useTagsStore.subscribe((tagsState) => {
      const { hiddenTagIds } = get();
      if (hiddenTagIds.length === 0) return;
      const live = new Set(tagsState.tags.map((tag) => tag.id));
      const pruned = hiddenTagIds.filter((id) => live.has(id));
      if (pruned.length !== hiddenTagIds.length) set({ hiddenTagIds: pruned });
   });

   return {
      activeMapId: null,
      nav: EMPTY_NAV,
      map: null,
      regions: [],
      brokenLinkRegionIds: [],
      extractableRegionIds: [],
      regionOpRequest: null,
      pins: [],
      selectedPinId: null,
      selectedRegionId: null,
      selectedPathId: null,
      selectedMeasurementId: null,
      activeVertex: null,
      openPlaces: [],
      selectedAssemblyIds: [],
      activeColor: undefined,
      legend: [],
      dimmedLegendKeys: [],
      hiddenTagIds: [],
      legendVisibilityMode: 'dim',
      armedLegendKey: null,
      viewLocked: false,
      status: 'idle',
      canUndo: false,
      canRedo: false,
      tool: 'select',
      regionKind: 'rect',
      regularSides: DEFAULT_REGULAR_SIDES,
      measureKind: 'ruler',
      measurementsVisible: true,
      snapIndicator: null,
      transition: null,
      previousLevel: null,
      textureReady: false,
      liveZoom: 1,
      fitNonce: 0,
      resetZoomNonce: 0,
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

            // Preserve the outgoing tab's descent before the reset wipes it (fires on switch-away and map->map),
            // so returning to it restores the deep node. Only when descended below root (root == activeMapId).
            if (activeMapId !== null && nav.currentNodeId !== null && nav.currentNodeId !== activeMapId) {
               navTrailCache[activeMapId] = nav;
            }

            flushPendingViewport();
            if (get().transition) set({ transition: null });
            clearPreviousLevel(); // a tab switch / reload abandons any in-flight cross-dissolve
            cancelActiveTiler();
            viewportCache = {};
            legendCache = {};
            loadedLineageRoot = null;
            // The tab's root changed (or closed): discard every node's undo history so the reused singleton
            // never carries one map's stacks into another.
            clearMapEngines();
            const runId = ++navRunId;
            if (id !== null) tabWrites(id).reset();

            if (id === null) {
               set({ activeMapId: null, nav: EMPTY_NAV, map: null, regions: [], brokenLinkRegionIds: [], extractableRegionIds: [], regionOpRequest: null, pins: [], selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null, openPlaces: [], selectedAssemblyIds: [], legend: [], dimmedLegendKeys: [], hiddenTagIds: [], legendVisibilityMode: 'dim', armedLegendKey: null, viewLocked: false, status: 'idle', tool: 'select', transition: null, importing: false, tiling: null });
               return;
            }
            // A returning tab with a captured descent restores its deep node (validated + truncated async);
            // a fresh point initializes at the root.
            const cachedNav = navTrailCache[id];
            const restoring = !!cachedNav && cachedNav.currentNodeId !== null && cachedNav.currentNodeId !== id;
            setActiveEngine(engineForNode(restoring ? cachedNav.currentNodeId! : id));
            set({
               activeMapId: id,
               nav: restoring ? cachedNav : { trail: [{ id, name: '', lineageRootId: id }], currentNodeId: id },
               map: null,
               regions: [],
               pins: [],
               selectedPinId: null,
               selectedRegionId: null,
               selectedPathId: null,
               selectedMeasurementId: null,
               activeVertex: null,
               openPlaces: [],
               selectedAssemblyIds: [],
               legend: [],
               dimmedLegendKeys: [],
               hiddenTagIds: [],
               legendVisibilityMode: 'dim',
               armedLegendKey: null,
               viewLocked: false,
               status: 'loading',
               tool: 'select',
               transition: null,
               importing: false,
               tiling: null,
            });
            if (restoring) {
               void restoreNavTrail(id, cachedNav, runId);
            } else {
               void loadNode(id, runId);
               void loadLineageSettings(id, runId);
            }
         },
         reloadActiveMap: () => {
            const rootId = get().activeMapId;
            if (rootId === null) return;
            // A reload intentionally resets to root; drop any captured descent so a later return can't resurrect
            // it (a re-id'd descendant would no longer resolve).
            delete navTrailCache[rootId];
            flushPendingViewport();
            if (get().transition) set({ transition: null });
            clearPreviousLevel(); // a tab switch / reload abandons any in-flight cross-dissolve
            cancelActiveTiler();
            viewportCache = {};
            legendCache = {};
            loadedLineageRoot = null;
            clearMapEngines();
            tabWrites(rootId).reset();
            const runId = ++navRunId;
            setActiveEngine(engineForNode(rootId));
            set({
               nav: { trail: [{ id: rootId, name: '', lineageRootId: rootId }], currentNodeId: rootId },
               map: null,
               regions: [],
               pins: [],
               selectedPinId: null,
               selectedRegionId: null,
               selectedPathId: null,
               selectedMeasurementId: null,
               activeVertex: null,
               openPlaces: [],
               selectedAssemblyIds: [],
               legend: [],
               dimmedLegendKeys: [],
               hiddenTagIds: [],
               legendVisibilityMode: 'dim',
               armedLegendKey: null,
               viewLocked: false,
               status: 'loading',
               tool: 'select',
               transition: null,
               importing: false,
               tiling: null,
            });
            void loadNode(rootId, runId);
            void loadLineageSettings(rootId, runId);
         },
         forgetMapNav: (rootId) => { delete navTrailCache[rootId]; },
         enterRegion: (region, fromRect) => {
            const curHop = get().nav.trail[get().nav.trail.length - 1];
            if (!curHop || curHop.id !== region.parentMapId) return; // stale region
            // A broken link opens nothing; surface its detail window (the broken state) instead of descending.
            if (region.target.kind === 'link' && get().brokenLinkRegionIds.includes(region.id)) {
               get().actions.openRegion(region.id);
               return;
            }
            flushPendingViewport(); // persist the outgoing node's camera before the marker moves
            // An owned region descends within the same lineage (legend + view lock carry over); a link crosses into
            // the referenced map's OWN lineage (it is its own root, so its tree-wide settings reload).
            const owned = region.target.kind === 'owned';
            const destId = region.target.kind === 'owned' ? region.target.childMapId : region.target.mapId;
            const lineageRootId = owned ? curHop.lineageRootId : destId;
            // Point the active stack at the destination node synchronously, in the same tick as the nav.
            setActiveEngine(engineForNode(destId));
            const runId = ++navRunId;
            capturePreviousLevel('enter'); // freeze the outgoing level for the cross-dissolve
            beginTransition('enter', fromRect ?? null);
            set((state) => ({
               nav: descend(state.nav, {
                  id: destId,
                  name: region.label,
                  lineageRootId,
                  ...(owned ? {} : { arrivedViaLinkRegionId: region.id }),
               }),
               map: null,
               regions: [],
               pins: [],
               selectedPinId: null,
               selectedRegionId: null,
               selectedPathId: null,
               selectedMeasurementId: null,
               activeVertex: null,
               openPlaces: [],
               status: 'loading',
               tool: 'select',
               textureReady: false,
            }));
            void loadNode(destId, runId);
            // Crossing a link enters another lineage; reload its legend + view lock (owned descent keeps them).
            if (!owned) void loadLineageSettings(lineageRootId, runId);
         },
         goToTrailNode: (index) => {
            const nav = get().nav;
            const target = nav.trail[index];
            if (!target || target.id === nav.currentNodeId) return;
            flushPendingViewport();
            // Point the active stack at the destination trail node synchronously, in the same tick as the nav.
            setActiveEngine(engineForNode(target.id));
            const runId = ++navRunId;
            capturePreviousLevel('back'); // freeze the outgoing level for the cross-dissolve
            beginTransition('back', null);
            set((state) => ({ nav: ascendTo(state.nav, index), map: null, regions: [], pins: [], selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null, openPlaces: [], status: 'loading', tool: 'select', textureReady: false }));
            void loadNode(target.id, runId);
            // Restore the destination lineage's legend + view lock only when the move crosses into another lineage.
            if (target.lineageRootId !== loadedLineageRoot) void loadLineageSettings(target.lineageRootId, runId);
         },
         goUp: () => {
            const index = parentIndex(get().nav);
            if (index !== null) get().actions.goToTrailNode(index);
         },
         revealNode: async (trail, pin) => {
            if (trail.length === 0) return;
            const targetId = trail[trail.length - 1].id;
            // The tab must already be pointed at this tree's root (the portal open focuses it before revealing).
            if (get().activeMapId !== trail[0].id) return;

            // Skip the reload when the node is already displayed; otherwise jump straight to it (no fly-in).
            const alreadyThere = get().nav.currentNodeId === targetId && get().status === 'ready';
            if (!alreadyThere) {
               flushPendingViewport();
               if (get().transition) set({ transition: null });
               clearPreviousLevel(); // a jump never cross-dissolves; drop any cover a fast nav left mid-flight
               setActiveEngine(engineForNode(targetId));
               const runId = ++navRunId;
               set({ nav: { trail, currentNodeId: targetId }, map: null, regions: [], pins: [], selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null, openPlaces: [], status: 'loading', tool: 'select', transition: null, textureReady: false });
               await loadNode(targetId, runId);
               if (runId !== navRunId || get().nav.currentNodeId !== targetId) return; // superseded mid-load
            }

            if (!pin) return;
            const marker = get().pins.find((entry) => entry.id === pin);
            if (!marker) return; // stale/absent POI: node opened, reveal is a graceful no-op
            if (marker.kind === 'poi') set((state) => ({ openPlaces: addOrFocus(state.openPlaces, { kind: 'poi', id: marker.id }), selectedPinId: marker.id, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null }));
            else set({ selectedPinId: marker.id, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null });
            set((state) => ({ centerNonce: state.centerNonce + 1, centerTarget: { x: marker.x, y: marker.y } }));
         },
         endTransition: (runId) => {
            if (get().transition?.runId !== runId) return;
            clearPreviousLevel(); // dissolve settled (or the safety timeout fired): drop the frozen cover
            set({ transition: null });
         },
         setTextureReady: (ready) => { if (get().textureReady !== ready) set({ textureReady: ready }); },
         setTool: (tool) => set({ tool, selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null, selectedAssemblyIds: [], snapIndicator: null }),
         setRegionKind: (regionKind) => set({ regionKind }),
         setRegularSides: (sides) => set({ regularSides: clampRegularSides(sides) }),
         setMeasureKind: (measureKind) => set({ measureKind }),
         createRegionShape: tracked(async (shape, transform) => {
            const parentId = get().nav.currentNodeId;
            if (!parentId) return;
            // A fresh region adopts the toolbar's armed colour (when set).
            const { region, child } = await createRegionWithChild(parentId, shape, transform, '', get().activeColor);
            // A fresh region opens its detail window (in edit, via the window's default-name heuristic) so it
            // can be named, mirroring a freshly-placed POI. It also becomes the selection, so closing the window
            // leaves it selected (and the selection toolbar available). Other open windows stay open.
            if (get().nav.currentNodeId === parentId) set((state) => ({ regions: [...state.regions, region], tool: 'select', openPlaces: addOrFocus(state.openPlaces, { kind: 'region', id: region.id }), selectedRegionId: region.id, selectedPinId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null }));
            await runMapMutation(createAddRegionCommand(region, child), { additive: true });
         }),
         createRegion: async (bounds) => {
            // A drawn bbox becomes a box-carried shape: center -> origin, size -> scaleX/scaleY, rotation 0.
            const { shape, transform } = regionShapeFromBounds(get().regionKind, bounds, get().regularSides);
            await get().actions.createRegionShape(shape, transform);
         },
         deleteRegion: tracked(async (regionId) => {
            const target = get().regions.find((entry) => entry.id === regionId);
            // Snapshot the subtree ONCE up front: it seeds the command's undo capture and sizes the undo toast.
            const snapshot = await snapshotRegionSubtree(regionId);
            // Optimistic remove; the command restores the snapshot on undo.
            set((state) => ({
               regions: state.regions.filter((region) => region.id !== regionId),
               openPlaces: removeOpenPlace(state.openPlaces, 'region', regionId),
               selectedRegionId: state.selectedRegionId === regionId ? null : state.selectedRegionId,
            }));
            await runMapMutation(createDeleteRegionCommand(regionId, snapshot), { additive: true });
            if (snapshot) {
               // Nested = descendant regions + every pin in the subtree (the region's own child map is implicit).
               const nested = snapshot.regions.length + snapshot.pins.length;
               notifyRegionDeleted(target?.label ?? '', nested, () => void get().actions.undo());
            }
         }),
         updateRegionDetail: tracked(async (id, patch) => {
            const region = get().regions.find((entry) => entry.id === id);
            if (!region) return;
            // Capture the OLD value of exactly the patched keys, so undo restores just those.
            const before: Partial<Pick<MapRegion, 'label' | 'body' | 'coverAssetHash' | 'color' | 'texture' | 'textureScale'>> = {};
            if ('label' in patch) before.label = region.label;
            if ('body' in patch) before.body = region.body;
            if ('coverAssetHash' in patch) before.coverAssetHash = region.coverAssetHash;
            if ('color' in patch) before.color = region.color;
            if ('texture' in patch) before.texture = region.texture;
            // The texture-scale slider previews in memory, so the current value is already the previewed one;
            // prefer the pre-preview snapshot for `before` when it matches this region.
            if ('textureScale' in patch) before.textureScale = regionTexturePreviewBefore?.id === id ? regionTexturePreviewBefore.textureScale : region.textureScale;
            regionTexturePreviewBefore = null;
            // An OWNED region's label IS its child map's name; keep the child in sync (so the breadcrumb shows the
            // name you gave the region), and revert both together. A link region's label is its own - it must never
            // rename the shared linked map.
            let childRename: RegionChildRename | undefined;
            if (patch.label !== undefined && region.target.kind === 'owned') {
               const childMapId = region.target.childMapId;
               const child = await getMap(childMapId);
               if (child) childRename = { childMapId, before: child.name, after: patch.label };
            }
            set((state) => ({ regions: state.regions.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)) }));
            await runMapMutation(createRegionRowCommand(id, before, patch, { childRename }), { additive: true });
         }),
         previewRegionTextureScale: (id, scale) => {
            // In-memory only: the map re-skins live as the slider drags; the release persists once via a command.
            if (!regionTexturePreviewBefore || regionTexturePreviewBefore.id !== id) {
               regionTexturePreviewBefore = { id, textureScale: get().regions.find((region) => region.id === id)?.textureScale };
            }
            set((state) => ({ regions: state.regions.map((region) => (region.id === id ? { ...region, textureScale: scale } : region)) }));
            bumpRevision();
         },
         moveRegion: (id, x, y) => {
            // Optimistic in-memory move; one coalesced undo step per drag (the engine merges the per-frame burst).
            const region = get().regions.find((entry) => entry.id === id);
            if (!region) return;
            const before = { transform: region.transform };
            const transform = { ...region.transform, x, y };
            set((state) => ({ regions: state.regions.map((entry) => (entry.id === id ? { ...entry, transform } : entry)) }));
            void runMapMutation(createRegionRowCommand(id, before, { transform }, { coalesceKey: `region-move:${id}` }), { additive: true });
         },
         previewRegionTransform: (id, transform) => {
            // In-memory only during a gizmo drag; the release persists once via commitRegionTransform. Snapshot
            // the pre-drag transform on the FIRST preview so the commit reverts to where the drag started.
            const region = get().regions.find((entry) => entry.id === id);
            if (!region) return;
            if (!regionTransformDragBefore || regionTransformDragBefore.id !== id) {
               regionTransformDragBefore = { id, transform: region.transform };
            }
            set((state) => ({ regions: state.regions.map((entry) => (entry.id === id ? { ...entry, transform } : entry)) }));
         },
         commitRegionTransform: (id) => {
            // One undo step per gesture: revert to the pre-drag snapshot, adopt the current (previewed) transform.
            const snapshot = regionTransformDragBefore;
            regionTransformDragBefore = null;
            const region = get().regions.find((entry) => entry.id === id);
            if (!snapshot || snapshot.id !== id || !region) return;
            void runMapMutation(createRegionRowCommand(id, { transform: snapshot.transform }, { transform: region.transform }), { additive: true });
         },
         moveRegionVertex: (id, index, x, y) => {
            const region = pathRegion(id);
            if (!region) return;
            const next = moveVertex(region.shape.points, index, x, y);
            if (next === region.shape.points) return; // out-of-range: nothing moved
            captureRegionShapeBefore(id, region.shape);
            patchRegionShapeInMemory(id, { ...region.shape, points: next });
         },
         setRegionVertexHandle: (id, index, handle) => {
            const region = pathRegion(id);
            if (!region) return;
            captureRegionShapeBefore(id, region.shape);
            patchRegionShapeInMemory(id, withRegionPathHandles(region.shape, setVertexHandle(region.shape.handles, index, handle)));
         },
         commitRegionShape: (id) => {
            // One undo step per gesture: revert to the pre-gesture snapshot, adopt the current (previewed) shape.
            const snapshot = regionShapeDragBefore;
            regionShapeDragBefore = null;
            const region = get().regions.find((entry) => entry.id === id);
            if (!snapshot || snapshot.id !== id || !region) return;
            void runMapMutation(createRegionRowCommand(id, { shape: snapshot.shape }, { shape: region.shape }), { additive: true });
         },
         insertRegionVertex: (id, segIndex, x, y) => {
            const region = pathRegion(id);
            if (!region) return;
            const next = insertVertexAtSegmentClosed(region.shape.points, segIndex, x, y);
            if (next === region.shape.points) return;
            // Keep handles aligned: the inserted vertex is auto (null).
            const handles = insertHandle(region.shape.handles, segIndex);
            const before = region.shape;
            const after = withRegionPathHandles({ ...region.shape, points: next }, handles);
            set((state) => ({ regions: state.regions.map((entry) => (entry.id === id ? { ...entry, shape: after } : entry)), activeVertex: { pathId: id, index: segIndex + 1 } }));
            void runMapMutation(createRegionRowCommand(id, { shape: before }, { shape: after }), { additive: true });
         },
         removeRegionVertex: (id, index) => {
            const region = pathRegion(id);
            if (!region) return;
            if (vertexCount(region.shape.points) <= 3) return; // a closed area keeps at least a triangle
            const next = removeVertex(region.shape.points, index);
            if (next === region.shape.points) return;
            // Keep handles aligned: drop the removed vertex's entry.
            const handles = removeHandle(region.shape.handles, index);
            const before = region.shape;
            const after = withRegionPathHandles({ ...region.shape, points: next }, handles);
            set((state) => ({ regions: state.regions.map((entry) => (entry.id === id ? { ...entry, shape: after } : entry)), activeVertex: null }));
            void runMapMutation(createRegionRowCommand(id, { shape: before }, { shape: after }), { additive: true });
         },
         clearRegionVertexHandle: (id, index) => {
            const region = pathRegion(id);
            if (!region) return;
            const handles = clearVertexHandle(region.shape.handles, index);
            if (handles === region.shape.handles) return; // already auto
            const before = region.shape;
            const after = withRegionPathHandles(region.shape, handles);
            patchRegionShapeInMemory(id, after);
            void runMapMutation(createRegionRowCommand(id, { shape: before }, { shape: after }), { additive: true });
         },
         // Opening (or refocusing) a region's window also selects it, so closing leaves it selected. Mirrors openPoi.
         openRegion: (id) => {
            if (id === null) return; // closing is closePlace; a null open is a no-op
            set((state) => ({ openPlaces: addOrFocus(state.openPlaces, { kind: 'region', id }), selectedRegionId: id }));
         },
         requestRegionOp: (op, regionId) => set({ regionOpRequest: { op, regionId }, selectedRegionId: regionId }),
         clearRegionOp: () => set({ regionOpRequest: null }),
         extractRegion: tracked(async (regionId, name, parentFolderId) => {
            const region = get().regions.find((entry) => entry.id === regionId);
            if (!region || region.target.kind !== 'owned') return null;
            const childId = region.target.childMapId;
            // The dialog's name is the standalone map's name; apply it to the child before it is promoted (the mint
            // reads the child row). A no-op when unchanged. Keep the original so undo can reverse the rename too:
            // the op's snapshot is taken after this rename, so its undo alone would revive the child under the new name.
            const originalName = (await getMap(childId))?.name;
            const trimmed = name.trim();
            const renamed = !!trimmed && trimmed !== originalName;
            if (renamed) await renameMap(childId, trimmed);
            const { newRootId, undo } = await extractRegionSubmap(regionId, parentFolderId);
            await resyncDisplayedNode();
            return {
               newRootId,
               undo: tracked(async () => {
                  await undo();
                  if (renamed && originalName !== undefined) await renameMap(childId, originalName);
                  await resyncDisplayedNode();
               }),
            };
         }),
         linkRegion: async (regionId, targetMapId, confirmReap) => {
            if (!get().regions.some((entry) => entry.id === regionId)) return null;
            const { reapedNonEmpty, undo } = await linkMapToRegion(regionId, targetMapId, { confirmReap });
            await resyncDisplayedNode();
            return { reapedNonEmpty, undo: tracked(async () => { await undo(); await resyncDisplayedNode(); }) };
         },
         convertRegionLink: tracked(async (regionId) => {
            if (!get().regions.some((entry) => entry.id === regionId)) return;
            await convertLinkToOwned(regionId);
            await resyncDisplayedNode();
         }),
         placePoi: tracked(async (x, y) => {
            const mapId = get().nav.currentNodeId;
            if (!mapId) return;
            // A fresh POI adopts the toolbar's armed colour (when set).
            const poi = await createPoi({ mapId, x, y, name: DEFAULT_POI_NAME, color: get().activeColor });
            if (get().nav.currentNodeId === mapId) {
               set((state) => ({ pins: [...state.pins, poi], tool: 'select' }));
               get().actions.openPoi(poi.id); // opens (or focuses) its window and selects it
            }
            await runMapMutation(createAddPinCommand(poi), { additive: true });
         }),
         movePin: (id, x, y) => {
            // Optimistic in-memory move; one coalesced undo step per drag (the engine merges the per-frame burst).
            const pin = get().pins.find((entry) => entry.id === id);
            if (!pin) return;
            const before = { x: pin.x, y: pin.y };
            set((state) => ({ pins: state.pins.map((entry) => (entry.id === id ? { ...entry, x, y } : entry)) }));
            void runMapMutation(createPinRowCommand(id, before, { x, y }, { coalesceKey: `pin-move:${id}` }), { additive: true });
         },
         updatePoi: async (id, patch) => {
            const poi = get().pins.find((entry): entry is MapPoi => entry.id === id && entry.kind === 'poi');
            if (!poi) return;
            // Capture the OLD value of exactly the patched keys, so undo restores just those.
            const before: Partial<Pick<MapPoi, 'name' | 'icon' | 'color' | 'target' | 'body' | 'coverAssetHash'>> = {};
            if ('name' in patch) before.name = poi.name;
            if ('icon' in patch) before.icon = poi.icon;
            if ('color' in patch) before.color = poi.color;
            if ('target' in patch) before.target = poi.target;
            if ('body' in patch) before.body = poi.body;
            if ('coverAssetHash' in patch) before.coverAssetHash = poi.coverAssetHash;
            set((state) => ({ pins: state.pins.map((pin) => (pin.id === id && pin.kind === 'poi' ? { ...pin, ...patch } : pin)) }));
            await runMapMutation(createPinRowCommand(id, before, patch), { additive: true });
         },
         deletePin: async (id) => {
            const pin = get().pins.find((entry) => entry.id === id);
            if (!pin) return;
            // Optimistic remove; the command captures the row (+ a POI's tag joins) before delete, so undo revives it.
            set((state) => ({
               pins: state.pins.filter((entry) => entry.id !== id),
               selectedPinId: state.selectedPinId === id ? null : state.selectedPinId,
               openPlaces: removeOpenPlace(state.openPlaces, 'poi', id),
            }));
            await runMapMutation(createDeletePinCommand(pin), { additive: true });
         },
         promoteQuickPin: tracked(async (id) => {
            const pin = get().pins.find((entry): entry is MapQuickPin => entry.id === id && entry.kind === 'quick');
            if (!pin) return;
            // Snapshot the legend type's look (icon + colour) so the POI stays recognizable; it then stands alone,
            // with no lingering legend link. A type with no icon leaves the POI iconless (its generic marker shows).
            const type = get().legend.find((entry) => entry.key === pin.legendKey);
            const poi = await createPoi({ mapId: pin.mapId, x: pin.x, y: pin.y, name: DEFAULT_POI_NAME, color: type?.color, icon: type?.icon });
            // Optimistic swap: drop the stamp, add the POI, select + open its window for naming (mirrors placePoi).
            if (get().nav.currentNodeId === pin.mapId) {
               set((state) => ({ pins: [...state.pins.filter((entry) => entry.id !== id), poi], tool: 'select' }));
               get().actions.openPoi(poi.id);
            }
            await runMapMutation(createPromotePinCommand(pin, poi), { additive: true });
         }),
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
            const before = node.paths ?? [];
            const after = [...before, path];
            // Mirror + drop to select and select the new path so restyle/move/delete are immediately usable.
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, paths: after }, tool: 'select', selectedPathId: path.id, selectedMeasurementId: null, activeVertex: null, selectedPinId: null, selectedRegionId: null, selectedAssemblyIds: [] } : {}));
            void runMapMutation(createNodeFieldCommand(nodeId, 'paths', before, after), { additive: true });
         },
         updatePath: async (id, patch) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.paths;
            if (!nodeId || !before) return;
            const after = before.map((path) => (path.id === id ? { ...path, ...patch } : path));
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, paths: after } } : {}));
            await runMapMutation(createNodeFieldCommand(nodeId, 'paths', before, after), { additive: true });
         },
         previewPath: (id, patch) => { capturePathsBefore(); patchPathInMemory(id, patch); },
         movePath: (id, points) => { capturePathsBefore(); patchPathInMemory(id, { points }); },
         movePathVertex: (id, index, x, y) => {
            const path = get().map?.paths?.find((entry) => entry.id === id);
            if (!path) return;
            const next = moveVertex(path.points, index, x, y);
            if (next !== path.points) { capturePathsBefore(); patchPathInMemory(id, { points: next }); }
         },
         insertPathVertex: (id, segIndex, x, y) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.paths;
            const path = before?.find((entry) => entry.id === id);
            if (!nodeId || !before || !path) return;
            const next = insertVertexAtSegment(path.points, segIndex, x, y);
            if (next === path.points) return;
            // Keep handles aligned: the inserted vertex is auto (null).
            const handles = insertHandle(path.handles, segIndex);
            const after = before.map((entry) => (entry.id === id ? withPathHandles({ ...entry, points: next }, handles) : entry));
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, paths: after }, activeVertex: { pathId: id, index: segIndex + 1 } } : {}));
            void runMapMutation(createNodeFieldCommand(nodeId, 'paths', before, after), { additive: true });
         },
         deletePathVertex: (id, index) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.paths;
            const path = before?.find((entry) => entry.id === id);
            if (!nodeId || !before || !path) return;
            const next = removeVertex(path.points, index); // same ref at the two-vertex floor
            if (next === path.points) return;
            // Keep handles aligned: drop the removed vertex's entry.
            const handles = removeHandle(path.handles, index);
            const after = before.map((entry) => (entry.id === id ? withPathHandles({ ...entry, points: next }, handles) : entry));
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, paths: after }, activeVertex: null } : {}));
            void runMapMutation(createNodeFieldCommand(nodeId, 'paths', before, after), { additive: true });
         },
         commitPaths: () => {
            // One undo step per gesture: build from the pre-gesture snapshot filled at the first move/preview.
            const nodeId = get().nav.currentNodeId;
            const before = pathsDragBefore;
            pathsDragBefore = null;
            const after = get().map?.paths;
            if (!nodeId || !before || !after) return;
            void runMapMutation(createNodeFieldCommand(nodeId, 'paths', before, after), { additive: true });
         },
         setActiveVertex: (value) => set({ activeVertex: value }),
         setPathVertexHandle: (id, index, handle) => {
            // Optimistic in-memory during a tangent-arm drag; persisted once on release via commitPaths.
            const path = get().map?.paths?.find((entry) => entry.id === id);
            if (!path) return;
            capturePathsBefore();
            patchPathInMemory(id, { handles: setVertexHandle(path.handles, index, handle) });
         },
         clearPathVertexHandle: async (id, index) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.paths;
            const path = before?.find((entry) => entry.id === id);
            if (!nodeId || !before || !path) return;
            const handles = clearVertexHandle(path.handles, index);
            if (handles === path.handles) return; // already auto
            const after = before.map((entry) => (entry.id === id ? withPathHandles(entry, handles) : entry));
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, paths: after } } : {}));
            await runMapMutation(createNodeFieldCommand(nodeId, 'paths', before, after), { additive: true });
         },
         clearPathHandles: async (id) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.paths;
            const path = before?.find((entry) => entry.id === id);
            if (!nodeId || !before || !path || !path.handles) return;
            const after = before.map((entry) => (entry.id === id ? withPathHandles(entry, undefined) : entry));
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, paths: after } } : {}));
            await runMapMutation(createNodeFieldCommand(nodeId, 'paths', before, after), { additive: true });
         },
         deletePath: async (id) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.paths;
            if (!nodeId || !before) return;
            const after = before.filter((path) => path.id !== id);
            set((state) => ({
               map: state.map && get().nav.currentNodeId === nodeId ? { ...state.map, paths: after } : state.map,
               selectedPathId: state.selectedPathId === id ? null : state.selectedPathId,
               activeVertex: state.activeVertex?.pathId === id ? null : state.activeVertex,
            }));
            await runMapMutation(createNodeFieldCommand(nodeId, 'paths', before, after), { additive: true });
         },
         addMeasurement: (kind, points, opts) => {
            const nodeId = get().nav.currentNodeId;
            const node = get().map;
            if (!nodeId || !node) return;
            const color = opts?.color ?? get().activeColor;
            const measurement: MapMeasurement = { id: cuid(), kind, points, ...(color ? { color } : {}) };
            const before = node.measurements ?? [];
            const after = [...before, measurement];
            // Stay armed - a ruler/compass session lays down many; recolour/move/delete happen later via select.
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, measurements: after } } : {}));
            void runMapMutation(createNodeFieldCommand(nodeId, 'measurements', before, after), { additive: true });
         },
         updateMeasurement: async (id, patch) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.measurements;
            if (!nodeId || !before) return;
            const after = before.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
            if (get().nav.currentNodeId === nodeId) set((state) => (state.map ? { map: { ...state.map, measurements: after } } : {}));
            await runMapMutation(createNodeFieldCommand(nodeId, 'measurements', before, after), { additive: true });
         },
         moveMeasurement: (id, points) => { captureMeasurementsBefore(); patchMeasurementInMemory(id, { points }); },
         commitMeasurements: () => {
            // One undo step per gesture: build from the pre-gesture snapshot filled at the first move.
            const nodeId = get().nav.currentNodeId;
            const before = measurementsDragBefore;
            measurementsDragBefore = null;
            const after = get().map?.measurements;
            if (!nodeId || !before || !after) return;
            void runMapMutation(createNodeFieldCommand(nodeId, 'measurements', before, after), { additive: true });
         },
         deleteMeasurement: async (id) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.measurements;
            if (!nodeId || !before) return;
            const after = before.filter((entry) => entry.id !== id);
            set((state) => ({
               map: state.map && get().nav.currentNodeId === nodeId ? { ...state.map, measurements: after } : state.map,
               selectedMeasurementId: state.selectedMeasurementId === id ? null : state.selectedMeasurementId,
            }));
            await runMapMutation(createNodeFieldCommand(nodeId, 'measurements', before, after), { additive: true });
         },
         toggleMeasurementsVisible: () => set((state) => ({ measurementsVisible: !state.measurementsVisible })),
         toggleChromeScale: tracked(async () => {
            const id = get().nav.currentNodeId;
            const node = get().map;
            if (!id || !node) return;
            const next = !node.chromeScalesWithZoom;
            await setMapChromeScale(id, next);
            if (get().nav.currentNodeId === id) set((state) => (state.map ? { map: { ...state.map, chromeScalesWithZoom: next } } : {}));
            bumpRevision();
         }),
         setMapMode: tracked(async (mode) => {
            const rootId = displayedRootId(get().nav);
            if (!rootId) return;
            const next = mode === 'view';
            if (get().viewLocked === next) return;
            await setMapViewLocked(rootId, next);
            if (displayedRootId(get().nav) !== rootId) return;
            legendCache[rootId] = { legend: get().legend, viewLocked: next };
            // Locking to View forces the select tool and drops authoring-only ephemerals; a reading selection stays.
            set(next ? { viewLocked: true, tool: 'select', activeVertex: null, selectedAssemblyIds: [], snapIndicator: null } : { viewLocked: false });
            bumpRevision();
         }),
         toggleMapMode: () => { void get().actions.setMapMode(get().viewLocked ? 'edit' : 'view'); },
         setSnapIndicator: (value) => set((state) => (state.snapIndicator === value ? {} : { snapIndicator: value })),
         openPoi: (id) => {
            if (id === null) return; // closing is closePlace; a null open is a no-op
            set((state) => ({ openPlaces: addOrFocus(state.openPlaces, { kind: 'poi', id }), selectedPinId: id }));
         },
         // Open/close/focus are UI ephemerals: plain set()s, never routed through the command engine / undo / revision.
         closePlace: (kind, id) => set((state) => ({ openPlaces: removeOpenPlace(state.openPlaces, kind, id) })),
         closeAllPlaces: () => set((state) => (state.openPlaces.length === 0 ? {} : { openPlaces: [] })),
         focusPlace: (kind, id) =>
            set((state) => ({
               openPlaces: moveToFront(state.openPlaces, kind, id),
               // The front window is always the selected element's window: reselect it, clearing the siblings.
               ...(kind === 'poi'
                  ? { selectedPinId: id, selectedRegionId: null }
                  : { selectedRegionId: id, selectedPinId: null }),
               selectedPathId: null,
               selectedMeasurementId: null,
               activeVertex: null,
            })),
         createQuickPinType: async (input) => {
            const type: QuickPinType = { key: cuid(), shape: input.shape, color: input.color, label: input.label, ...(input.icon ? { icon: input.icon } : {}) };
            const rootId = displayedRootId(get().nav);
            const before = get().legend;
            const after = [...before, type];
            set({ legend: after, armedLegendKey: type.key });
            if (rootId) {
               legendCache[rootId] = { legend: after, viewLocked: get().viewLocked };
               await runMapMutation(createNodeFieldCommand(rootId, 'legend', before, after), { additive: true });
            }
            return type.key;
         },
         updateQuickPinType: async (key, patch) => {
            // A stamp carries only its `legendKey`, so patching the type re-skins every stamp of it at once.
            const rootId = displayedRootId(get().nav);
            const before = get().legend;
            const after = before.map((type) => (type.key === key ? { ...type, ...patch } : type));
            set({ legend: after });
            if (rootId) {
               legendCache[rootId] = { legend: after, viewLocked: get().viewLocked };
               await runMapMutation(createNodeFieldCommand(rootId, 'legend', before, after), { additive: true });
            }
         },
         countStampsOfType: async (key) => {
            const rootId = displayedRootId(get().nav);
            if (!rootId) return 0;
            const mapIds = await collectSubtreeMapIds(rootId);
            return countQuickPinsByLegendKey(mapIds, key);
         },
         deleteQuickPinType: async (key) => {
            const rootId = displayedRootId(get().nav);
            // Optimistic remove of the type + its stamps tree-wide (a stamp with no backing type has no style);
            // the command captures the type and every stamp before delete, so undo restores them.
            set((state) => ({
               legend: state.legend.filter((type) => type.key !== key),
               pins: state.pins.filter((pin) => !(pin.kind === 'quick' && pin.legendKey === key)),
               dimmedLegendKeys: state.dimmedLegendKeys.filter((dimmed) => dimmed !== key),
               armedLegendKey: state.armedLegendKey === key ? null : state.armedLegendKey,
            }));
            if (rootId) {
               legendCache[rootId] = { legend: get().legend, viewLocked: get().viewLocked };
               await runMapMutation(createDeleteQuickPinTypeCommand(rootId, key), { additive: true });
            }
         },
         armLegendKey: (key) => set({ armedLegendKey: key }),
         stampQuickPin: tracked(async (x, y) => {
            const mapId = get().nav.currentNodeId;
            const legendKey = get().armedLegendKey;
            if (!mapId || !legendKey) return;
            const pin = await createQuickPin({ mapId, legendKey, x, y });
            if (get().nav.currentNodeId === mapId) set((state) => ({ pins: [...state.pins, pin] }));
            await runMapMutation(createAddPinCommand(pin), { additive: true });
         }),
         toggleLegendDim: (key) =>
            set((state) => ({
               dimmedLegendKeys: state.dimmedLegendKeys.includes(key)
                  ? state.dimmedLegendKeys.filter((dimmed) => dimmed !== key)
                  : [...state.dimmedLegendKeys, key],
            })),
         clearLegendDim: () => set({ dimmedLegendKeys: [] }),
         toggleTagHidden: (tagId) =>
            set((state) => ({
               hiddenTagIds: state.hiddenTagIds.includes(tagId)
                  ? state.hiddenTagIds.filter((id) => id !== tagId)
                  : [...state.hiddenTagIds, tagId],
            })),
         soloTag: (tagId, inUseTagIds) =>
            set((state) => {
               const others = inUseTagIds.filter((id) => id !== tagId);
               // Already spotlit on this tag (every other in-use tag hidden, this one shown): re-soloing restores.
               const alreadySolo = others.length > 0 && !state.hiddenTagIds.includes(tagId) && others.every((id) => state.hiddenTagIds.includes(id));
               return { hiddenTagIds: alreadySolo ? [] : others };
            }),
         clearHiddenTags: () => set({ hiddenTagIds: [] }),
         setLegendVisibilityMode: (mode) => set({ legendVisibilityMode: mode }),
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
         enterAssemble: tracked(async () => {
            const node = get().map;
            if (!node) return;
            // Seed the assembly with the baked image as its base layer the first time in, so Assemble reads
            // as "add more onto this map" rather than a blank slate. A fresh (imageless) node starts empty.
            if ((!node.assembly || node.assembly.images.length === 0) && node.imageAssetHash && node.dims) {
               const seed: AssemblyImage = { id: cuid(), assetHash: node.imageAssetHash, dims: node.dims, x: 0, y: 0, scale: DEFAULT_ASSEMBLY_SCALE, rotation: 0, z: 0 };
               await updateAssembly(node.id, { images: [seed] });
               if (get().nav.currentNodeId === node.id) set((state) => (state.map ? { map: { ...state.map, assembly: { images: [seed] } } } : {}));
            }
            set({ tool: 'assemble', selectedPinId: null, selectedRegionId: null, selectedPathId: null, selectedMeasurementId: null, activeVertex: null, selectedAssemblyIds: [], openPlaces: [] });
            bumpRevision();
         }),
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
            const after = [...images, layer];
            if (get().nav.currentNodeId === id) set((state) => ({ map: state.map ? { ...state.map, assembly: { images: after } } : state.map, selectedAssemblyIds: [layer.id] }));
            void runMapMutation(createNodeFieldCommand(id, 'assembly', { images }, { images: after }), { additive: true });
         },
         moveAssemblyImage: (id, x, y) => { captureAssemblyBefore(); patchAssemblyImage(id, { x, y }); },
         scaleAssemblyImage: (id, scale) => { captureAssemblyBefore(); patchAssemblyImage(id, { scale: Math.max(MIN_ASSEMBLY_SCALE, scale) }); },
         commitAssembly: () => {
            // One undo step per gesture: build from the pre-gesture snapshot filled at the first move/scale.
            const nodeId = get().nav.currentNodeId;
            const before = assemblyDragBefore;
            assemblyDragBefore = null;
            const after = get().map?.assembly?.images;
            if (!nodeId || !before || !after) return;
            void runMapMutation(createNodeFieldCommand(nodeId, 'assembly', { images: before }, { images: after }), { additive: true });
         },
         restackAssemblyImage: (id, to) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.assembly?.images;
            if (!nodeId || !before) return;
            const zs = before.map((image) => image.z);
            const z = to === 'front' ? Math.max(...zs) + 1 : Math.min(...zs) - 1;
            const after = before.map((image) => (image.id === id ? { ...image, z } : image));
            set((state) => (state.map ? { map: { ...state.map, assembly: { images: after } } } : {}));
            void runMapMutation(createNodeFieldCommand(nodeId, 'assembly', { images: before }, { images: after }), { additive: true });
         },
         removeAssemblyImage: (id) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.assembly?.images;
            if (!nodeId || !before) return;
            const after = before.filter((image) => image.id !== id);
            set((state) => ({ map: state.map ? { ...state.map, assembly: { images: after } } : state.map, selectedAssemblyIds: state.selectedAssemblyIds.filter((selected) => selected !== id) }));
            void runMapMutation(createNodeFieldCommand(nodeId, 'assembly', { images: before }, { images: after }), { additive: true });
         },
         alignAssemblyImages: (edge) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.assembly?.images;
            const selected = get().selectedAssemblyIds;
            if (!nodeId || !before || selected.length < 2) return;
            const rects = Object.fromEntries(before.filter((image) => selected.includes(image.id)).map((image) => [image.id, { x: image.x, y: image.y, width: image.dims.width * image.scale, height: image.dims.height * image.scale }]));
            const positions = alignPositions(rects, edge);
            const after = before.map((image) => (positions[image.id] ? { ...image, ...positions[image.id] } : image));
            set((state) => (state.map ? { map: { ...state.map, assembly: { images: after } } } : {}));
            void runMapMutation(createNodeFieldCommand(nodeId, 'assembly', { images: before }, { images: after }), { additive: true });
         },
         distributeAssemblyImages: (axis) => {
            const nodeId = get().nav.currentNodeId;
            const before = get().map?.assembly?.images;
            const selected = get().selectedAssemblyIds;
            if (!nodeId || !before || selected.length < 3) return;
            const rects = Object.fromEntries(before.filter((image) => selected.includes(image.id)).map((image) => [image.id, { x: image.x, y: image.y, width: image.dims.width * image.scale, height: image.dims.height * image.scale }]));
            const positions = distributePositions(rects, axis);
            const after = before.map((image) => (positions[image.id] ? { ...image, ...positions[image.id] } : image));
            set((state) => (state.map ? { map: { ...state.map, assembly: { images: after } } } : {}));
            void runMapMutation(createNodeFieldCommand(nodeId, 'assembly', { images: before }, { images: after }), { additive: true });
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
         setScale: tracked(async (nodeId, scale) => {
            // Direct persist, then mirror onto the in-memory node if it is still the displayed one. Never undoable.
            await setMapScale(nodeId, scale);
            set((state) => (state.map && state.map.id === nodeId ? { map: { ...state.map, scale: scale ?? undefined } } : {}));
            bumpRevision();
         }),
         rename: tracked(async (name) => {
            const id = get().nav.currentNodeId;
            if (!id) return;
            let itemRename: Promise<void> | undefined;
            const writes = activeWrites();
            await renameMap(id, name);
            const node = get().map;
            // A child node's name IS its parent region's label; sync the region so entering it again shows this name.
            if (node?.parentMapId) {
               const region = await getRegionByChild(id);
               if (region) await updateRegion(region.id, { label: name });
            } else if (node && node.parentMapId == null) {
               // A root's name is its own drawer item's name: sync the denormalized `MAP` item (db.maps is the source).
               itemRename = writes.track(syncMapItemName(id, name)).catch((error) => {
                  console.error('Failed to sync map drawer item name:', error);
               });
            }
            if (get().nav.currentNodeId === id) {
               set((state) => ({
                  map: state.map ? { ...state.map, name } : state.map,
                  nav: renameTrailNode(state.nav, id, name),
               }));
            }
            bumpRevision();
            await itemRename;
         }),
         saveViewport: (mapId, viewport) => {
            viewportCache[mapId] = viewport; // immediate in-session cache, no render
            pendingViewport = { mapId, viewport };
            if (viewportTimer) clearTimeout(viewportTimer);
            viewportTimer = setTimeout(flushPendingViewport, VIEWPORT_SAVE_DEBOUNCE_MS);
         },
         flushViewport: () => flushPendingViewport(),
         flush: async (rootId) => {
            if (get().activeMapId === rootId) flushPendingViewport();
            const writes = tabWrites(rootId);
            await writes.settled();
            // Covers what reaches the database without passing through this store's edits.
            const settled = await waitForMapWrites();
            return settled && writes.allStored();
         },
         setLiveZoom: (zoom) => { if (get().liveZoom !== zoom) set({ liveZoom: zoom }); },
         requestFit: () => set((state) => ({ fitNonce: state.fitNonce + 1 })),
         requestResetZoom: () => set((state) => ({ resetZoomNonce: state.resetZoomNonce + 1 })),
         centerOn: (x, y) => set((state) => ({ centerNonce: state.centerNonce + 1, centerTarget: { x, y } })),
         undo: tracked(async () => {
            // Gate on a fully loaded node: nav swaps the stack synchronously but `loadNode` is async, so a
            // keypress mid-load must not revert against rows that have not landed.
            if (get().status !== 'ready' || !mapActiveEngine) return;
            await mapActiveEngine.undo();
            await resyncDisplayedNode();
         }),
         redo: tracked(async () => {
            if (get().status !== 'ready' || !mapActiveEngine) return;
            await mapActiveEngine.redo();
            await resyncDisplayedNode();
         }),
      },
   };
});

// A node's rows land after the nav swaps its engine, so recompute undo/redo availability whenever load
// status changes (covers a swap onto a not-yet-ready node whose engine already holds history).
useMapStore.subscribe((state, prev) => {
   if (state.status !== prev.status) syncUndoRedo();
});

/** Selector for the map action bag (stable reference). */
export const useMapActions = () => useMapStore((state) => state.actions);

/** The active map tab's root id, reactive - drives the workspace surface switch. */
export const useActiveMapId = (): string | null => useMapStore((state) => state.activeMapId);

/** The displayed node's lineage root id, reactive. Keys every tree-wide read; equals `activeMapId` on owned-only trees. */
export const useDisplayedMapRootId = (): string | null => useMapStore((state) => displayedRootId(state.nav));

/** The tab's edit gate, reactive: true when authoring is allowed, false in the locked View mode. */
export const useMapEditable = (): boolean => useMapStore((state) => !state.viewLocked);
