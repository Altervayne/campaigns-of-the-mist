// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { Vec2 } from '@/lib/geometry/vector';

/*
 * A Map is a tree of nodes; each node is one authored image plus its own camera. The tree edge is
 * `parentMapId` (null = a root map). B1 renders every image as a single texture, so a node needs
 * only its source-image pointer, natural dimensions, and a saved viewport - descent, scale, and pins
 * arrive in later slices. The whole node persists inline in the `maps` store (no sub-tables yet).
 */

/** A source image's natural pixel dimensions, measured at import. */
export interface MapDims {
   width: number;
   height: number;
}

/**
 * The tile plan for an oversized map (source long edge over the single-image cap). A small overview
 * texture is always resident; full-res tiles cover the visible region only once zoomed past overview
 * resolution. Present only on oversized nodes - a common-case map leaves this null and renders one
 * `<img>`.
 */
export interface MapTileset {
   /** Full-res tile edge in source pixels. */
   tileSize: number;
   /** Tile columns across the source ({@link MapNode.dims} width / {@link tileSize}, rounded up). */
   cols: number;
   /** Tile rows down the source. */
   rows: number;
   /** The downscaled overview's dimensions (the always-resident base texture). */
   overview: MapDims;
   /**
    * Generation state: `pending` while the worker runs, `ready` once every tile is stored, `error` on failure,
    * `evicted` once the full-res tiles were dropped under storage pressure (overview kept; regenerates from the
    * retained source on next open).
    */
   status: 'pending' | 'ready' | 'error' | 'evicted';
}

/** An axis-aligned rectangle in the parent node's source (level-0) pixel space (a bbox / AABB). */
export interface MapRegionBounds {
   x: number;
   y: number;
   width: number;
   height: number;
}

/*
 * REGION GEOMETRY - FROZEN CONVENTIONS (load-bearing; changing any one is a real migration):
 *
 *   - Unit rect     = [-0.5, 0.5]^2 (centered at the origin, edge length 1).
 *   - Unit ellipse  = circle of radius 0.5 (x^2 + y^2 = 0.25).
 *   - regularPolygon= circumradius 0.5, FIRST vertex at -90deg (straight up, y-down CSS frame).
 *   - Transform order = T . R . S : scale in LOCAL space FIRST, THEN rotate, THEN translate.
 *   - HYBRID storage:
 *       * parametric kinds (rect / ellipse / regularPolygon) store the UNIT shape; the transform's
 *         scaleX / scaleY carry the real size. Non-uniform scale is MANDATORY (a rect needs sx != sy).
 *       * point kinds (polygon / path) store RAW LOCAL-px vertices, authored at scale 1 / rotation 0;
 *         their transform starts a pure translate. A future scale/rotate gizmo moves them via the
 *         transform WITHOUT rewriting the points. Points are NOT normalized to 0..1. A `polygon` keeps
 *         a straight vertex ring ({@link Vec2}[]); a `path` mirrors {@link MapPath} - a flat coord-pair
 *         array with optional per-vertex bezier tangents - and is inherently CLOSED (a region is an area).
 *   - `transform` is present on EVERY kind (never optional-per-kind). Decomposed {scaleX, scaleY,
 *     rotation}, never a raw matrix - there is no shear field, ever. New shape kinds are additive only;
 *     a `kind` string is never renamed or reused.
 */

/**
 * A region's shape, in its own unit/local space (the {@link RegionTransform} places it in the world).
 * `rect` / `ellipse` / `regularPolygon` are box-drawn; `polygon` is a hand-drawn straight ring; `path` is
 * a hand-drawn CLOSED bezier - flat local coord-pairs `[x0, y0, x1, y1, ...]` with optional per-vertex
 * tangents (mirrors {@link MapPath}, reusing its bezier machinery). A new kind is additive only.
 */
export type RegionShape =
   | { kind: 'rect' }
   | { kind: 'ellipse' }
   | { kind: 'regularPolygon'; sides: number }
   | { kind: 'polygon'; points: Vec2[] }
   | { kind: 'path'; points: number[]; handles?: (MapPathHandle | null)[] };

/**
 * A region's fill style. `none` is outline-only (the default); `solid` is a translucent flat fill; the rest
 * are SVG `<pattern>` fills (stripes / dots) tinted by the region's colour. Additive only - a value is never
 * renamed or reused.
 */
export type RegionTexture =
   | 'none'
   | 'solid'
   | 'stripes-vertical'
   | 'stripes-horizontal'
   | 'stripes-diagonal-down'
   | 'stripes-diagonal-up'
   | 'dots'
   | 'cross-dots';

/** The placement of a region's shape in the parent's source (level-0) space; applied as T . R . S. */
export interface RegionTransform {
   /** Translate: the shape's origin in parent level-0 px. */
   x: number;
   y: number;
   /** Local-space scale (> 0); for parametric kinds this carries the shape's size. Non-uniform allowed. */
   scaleX: number;
   scaleY: number;
   /** Rotation in degrees, normalized to [0, 360), applied about the local origin (center-origin CSS rotate). */
   rotation: number;
}

/**
 * What a region opens. `owned` is a child node in the SAME tree (child.parentMapId === region.parentMapId,
 * the hard 1:1 tree edge, garbage-collected by reference like any other map); `link` is a live reference to a
 * STANDALONE map's root (its own drawer item and lineage, no back-pointer, many regions may reference one
 * root). Additive only - a kind is never renamed. The union makes "owned has a child, link has a map, never
 * both" unrepresentable-otherwise.
 */
export type RegionTarget =
   | { kind: 'owned'; childMapId: string }
   | { kind: 'link'; mapId: string };

/**
 * A region: a SHAPE on a PARENT node that opens a target when entered. An OWNED target is a child
 * {@link MapNode} in the same tree (its own image, tileset, regions), linked back by `parentMapId`; a LINK
 * target is a standalone map referenced live. Entering an owned region descends within the same map tab; a
 * link crosses into the referenced map's own lineage.
 */
export interface MapRegion {
   /** Stable region id (cuid). */
   id: string;
   /** The node this region is drawn on. */
   parentMapId: string;
   /** What this region opens: an owned child node, or a live link to a standalone map. */
   target: RegionTarget;
   /** The region's primitive shape, in unit/local space. */
   shape: RegionShape;
   /** Where the shape sits in the parent's source (level-0) space. */
   transform: RegionTransform;
   /** Optional label shown on the region and in the breadcrumb crumb (the place's name). */
   label: string;
   /** Optional markdown description, shown in the shared detail window. */
   body?: string;
   /** Optional cover image, content-addressed in the shared `assets` store (shown in the detail window). */
   coverAssetHash?: string;
   /** Optional hex tint for the shape's fill + outline (content colour, not a theme token). */
   color?: string;
   /** Optional fill style; absent/`none` renders outline-only. */
   texture?: RegionTexture;
   /** Optional pattern-tile scale (coarser/finer); default 1, clamped on write. Ignored by `none`/`solid`. */
   textureScale?: number;
   /** Epoch ms the region was created. */
   createdAt: number;
   /** Epoch ms of the last mutation. */
   updatedAt: number;
}

/*
 * PINS - a `kind`-discriminated marker on a map node (mirrors `boardItems`). Two kinds share the store:
 *   - `poi` (built now): a named Point of Interest that OPENS something (a board/note/pdf page via a
 *     `cotm://` link). Carries optional icon/color + a markdown body, and rides the global tag join
 *     (`tagAssignments`, `entityType: 'mapLocation'`, `entityId` = the pin id).
 *   - `quick` (reserved for B5b): a lightweight stamp referencing a map-local legend entry by `legendKey`.
 * Only `poi` is authored today; `quick` is reserved so it slots in with no migration.
 */

/** Fields every pin carries, keyed by `mapId` and positioned in the node's source (level-0) px. */
interface MapPinBase {
   /** Stable pin id (cuid); also the `tagAssignments` entityId for a POI. */
   id: string;
   /** The node this pin sits on. */
   mapId: string;
   /** Position in the node's source (level-0) pixel space. */
   x: number;
   y: number;
   /** Sort key among a node's pins. */
   order: number;
   createdAt: number;
   updatedAt: number;
}

/** A Point of Interest: named, opens a target, tagged, with an optional icon/color and markdown body. */
export interface MapPoi extends MapPinBase {
   kind: 'poi';
   /** Display name (shown on hover + in the detail window). */
   name: string;
   /** Optional glyph name from the shared portal icon catalog (a name, never an asset hash). */
   icon?: string;
   /** Optional hex tint for the marker (content colour, not a theme token). */
   color?: string;
   /** Optional `cotm://` link the Open button runs (a board/note/pdf page). */
   target?: string;
   /** Optional markdown blurb. */
   body?: string;
   /** Optional cover image, content-addressed in the shared `assets` store (shown in the detail window). */
   coverAssetHash?: string;
}

/** A quick-pin stamp (reserved for B5b): a lightweight marker styled by a map-local legend entry. */
export interface MapQuickPin extends MapPinBase {
   kind: 'quick';
   /** References the map-local legend entry that owns this stamp's shape/icon/colour. */
   legendKey: string;
}

/** A pin on a map node: a Point of Interest, or a quick-pin stamp. */
export type MapPin = MapPoi | MapQuickPin;

/** The marker forms a quick-pin type can take (rendered by the shared `QuickPinShape`). */
export type QuickPinShapeKind = 'dot' | 'ring' | 'teardrop' | 'square' | 'diamond' | 'triangle' | 'star' | 'banner';

/**
 * A quick-pin TYPE: a map-local (tree-wide) legend entry owning the style every stamp of it wears.
 * Restyling the type re-skins all its stamps at once; a {@link MapQuickPin} row only references it by
 * `key`. Stored on the ROOT node's {@link MapNode.legend} and shared across the whole map tree - these
 * are per-dungeon and disposable, deliberately NOT global tags.
 */
export interface QuickPinType {
   /** Stable key (cuid); the {@link MapQuickPin.legendKey} that stamps reference. */
   key: string;
   /** The marker form. */
   shape: QuickPinShapeKind;
   /** Optional glyph inside the shape, from the shared portal icon catalog (a name, never an asset hash). */
   icon?: string;
   /** Hex fill colour (content, not a theme token). */
   color: string;
   /** Display label (shown in the legend + picker). */
   label: string;
}

/**
 * A node's real-world scale, set by calibrating a known distance. Per-node and nullable (a district plan
 * and the kingdom map differ; most nodes stay uncalibrated). `unitsPerPx` is real units per LEVEL-0 (source)
 * pixel, so it survives zoom and tiling. The calibration `segment` is kept in level-0/world coords so it
 * stays re-editable: dragging a new one recomputes the ratio.
 */
export interface MapScale {
   /** Real-world units per LEVEL-0 (source) pixel. */
   unitsPerPx: number;
   /** Free-text unit label shown on the scale bar (`mi`, `km`, `leagues`, `hexes`…). */
   unit: string;
   /** The calibration line in level-0/world coords (re-editable). */
   segment: { ax: number; ay: number; bx: number; by: number };
}

/*
 * ASSEMBLY - the re-editable SOURCE behind a node's baked background. A node can composite several source
 * images into one raster: those images are RETAINED as layers so the assembly reopens and rearranges, then
 * re-bakes. `imageAssetHash`/`dims`/`tileset` stay the BAKED result the render surface shows; `assembly` is
 * the source it was baked from. A single-import node has no `assembly`.
 */

/** One source image placed in a node's assembly, positioned in the node's LEVEL-0 (world) space. */
export interface AssemblyImage {
   /** Stable layer id (cuid). */
   id: string;
   /** Content-addressed `mapAssets` hash of the source image. */
   assetHash: string;
   /** The source image's natural dimensions. */
   dims: MapDims;
   /** Top-left in the node's level-0 (world) space. */
   x: number;
   y: number;
   /** Uniform scale (> 0). */
   scale: number;
   /** Rotation in degrees about the box center; 0 today (no rotate handle yet). */
   rotation: number;
   /** Stacking order (higher draws on top). */
   z: number;
}

/** A node's re-editable multi-image source: the layers a baked background was composited from. */
export interface MapAssembly {
   images: AssemblyImage[];
}

/*
 * PATHS - persistent styled routes drawn directly with the path tool. Vertices are flat level-0/world coord
 * pairs, so a route survives zoom + tiling and re-calibration recomputes its length for free. Distance is
 * DERIVED (length x unitsPerPx), never stored. Curve model is a `smoothness` amount (0 straight .. 1 max curve);
 * editable bezier handles are a later slice. Paths reference no assets, so they contribute nothing to the sweep.
 */

/** A route's stroke pattern. Additive only - a value is never renamed or reused. */
export type MapPathLineStyle = 'solid' | 'dashed' | 'dotted';

/**
 * One vertex's MANUAL bezier tangents, as control-point offsets in WORLD units from the anchor. `out` shapes the
 * curve leaving the vertex (toward the next), `in` the curve arriving at it (toward the previous). A manual handle
 * OVERRIDES the smoothness-derived auto-tangent for that vertex; a null/absent entry stays auto (follows the
 * smoothness slider). A smooth anchor keeps `in = -out`; breaking symmetry makes a corner.
 */
export interface MapPathHandle {
   in: [number, number];
   out: [number, number];
}

/** A saved styled route on a map node. */
export interface MapPath {
   /** Stable path id (cuid). */
   id: string;
   /** The vertices as flat level-0/world coord pairs `[x0, y0, x1, y1, ...]`. */
   points: number[];
   /** Optional content colour for the core stroke; falls back to the map accent when unset. */
   color?: string;
   /** Curve amount through the vertices: 0 = straight polyline, 1 = max curvature (Catmull-Rom tension). */
   smoothness: number;
   /**
    * Optional manual bezier tangents, aligned 1:1 with `points`' vertices; a `null` (or absent/short) entry uses
    * the smoothness-derived auto-tangent. Absent entirely means every vertex is auto (an untouched route). A manual
    * entry overrides the slider for that one vertex, so the slider still shapes the rest.
    */
   handles?: (MapPathHandle | null)[];
   /** The stroke pattern. */
   lineStyle: MapPathLineStyle;
   /** Core stroke thickness (screen px at zoom 1; non-scaling like the casing). */
   width: number;
   /** Optional name. */
   label?: string;
   /** Whether the derived length chip shows; absent defaults to true (`normalizePath` backfills it). */
   showLength?: boolean;
}

/*
 * MEASUREMENTS - persistent annotations that READ a real-world quantity, kept in a toggleable layer. A ruler
 * reads a two-point straight distance; a compass reads a circle's radius and the area it encloses. Points are
 * flat level-0/world coord pairs, so a measurement survives zoom + tiling and re-calibration recomputes its
 * reading for free. The quantities are DERIVED (length/radius x unitsPerPx), never stored. Measurements
 * reference no assets, so they contribute nothing to the asset sweep.
 */

/** A persistent measurement on a map node: a ruler (straight distance) or a compass (radius + enclosed area). */
export interface MapMeasurement {
   /** Stable measurement id (cuid). */
   id: string;
   /** The reading kind: a two-point ruler, or a center + edge compass. */
   kind: 'ruler' | 'compass';
   /**
    * Flat level-0/world coord pairs. Ruler: `[ax, ay, bx, by]` (the two ends). Compass: `[cx, cy, ex, ey]`
    * (the center, then a radius-defining edge point; radius = distance from center to edge).
    */
   points: number[];
   /** Optional content colour for the core stroke; falls back to the map accent when unset. */
   color?: string;
}

/**
 * The serialized form of a whole map TREE: the root node, every descendant, and their rows. The envelope
 * (`fileType: 'FULL_MAP'`) carries this as its content, plus two asset channels (node/layer image bytes in
 * `mapAssets`, cover/body images in the shared `assets`). Node id === map id, so `maps[i].parentMapId`,
 * `regions[i].parentMapId`, an owned region's `target.childMapId`, and `pins[i].mapId` all resolve within `maps`.
 */
export interface FullMap {
   /** The tree root's node id (=== map id). Exactly one `maps[i].parentMapId === null`; that node is the root. */
   rootId: string;
   /** Denormalized root name, for the filename and the "Imported from" paths that need no DB read. */
   name: string;
   /** Root + every descendant node, verbatim rows. Exactly ONE has `parentMapId === null`. */
   maps: MapNode[];
   /** Every region authored on any node in `maps` (parentMapId in `maps`; an owned target's childMapId too). */
   regions: MapRegion[];
   /** Every pin on any node in `maps` (mapId in `maps`). */
   pins: MapPin[];
}

/** One map node: an image and the camera onto it, positioned in a tree by {@link MapNode.parentMapId}. */
export interface MapNode {
   /** Stable node id (cuid). */
   id: string;
   /** Parent node id, or `null` for a root map. Every B1 map is a root. */
   parentMapId: string | null;
   /** Display name, shown on the tab. */
   name: string;
   /** Content-addressed `mapAssets` hash of the source image, or `null` before one is imported. */
   imageAssetHash: string | null;
   /** The source image's natural dimensions, or `null` before one is imported. */
   dims: MapDims | null;
   /** The tile plan for an oversized image, or `null`/absent for a common-case single-texture map. */
   tileset?: MapTileset | null;
   /** The tree's quick-pin legend, stored on the ROOT node only (shared across every node of the tree). */
   legend?: QuickPinType[];
   /** The node's real-world scale, or absent when uncalibrated (most nodes). */
   scale?: MapScale;
   /** The re-editable source layers this node's baked image was composited from, or absent for a single import. */
   assembly?: MapAssembly;
   /** Saved measured routes on this node, or absent when none was kept. */
   paths?: MapPath[];
   /** Persistent measurements (rulers + compasses) on this node, or absent when none was drawn. */
   measurements?: MapMeasurement[];
   /** When true, screen-anchored chrome (pins, labels, region pills, reading chips) scales with the camera zoom; absent/false keeps it a constant on-screen size. */
   chromeScalesWithZoom?: boolean;
   /** When true, the tab opens LOCKED for viewing (navigate + read only, no authoring); absent/false is Edit (the default). Stored on the ROOT node only, shared tree-wide (like the legend). */
   viewLocked?: boolean;
   /** Last saved camera, or `null` to fit-on-open. */
   viewport: Viewport | null;
   /** Sibling sort key among nodes sharing a parent. */
   order: number;
   /** Epoch ms the node was created. */
   createdAt: number;
   /** Epoch ms of the last mutation. */
   updatedAt: number;
}
