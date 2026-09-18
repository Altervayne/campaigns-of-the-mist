// -- Library Imports --
import cuid from 'cuid';

// -- Map Data Layer Imports --
import { clampTextureScale } from '@/lib/maps/regionTexture';

// -- Local Imports --
import { DEMO_ID_PREFIX, isDemoId } from './demoSentinels';

// -- Type Imports --
import type {
   MapMeasurement,
   MapNode,
   MapPath,
   MapPin,
   MapPoi,
   MapQuickPin,
   MapRegion,
   MapAssembly,
   MapScale,
   MapTileset,
   QuickPinType,
   RegionShape,
   RegionTarget,
   RegionTransform,
} from '@/lib/types/map';
import type { Viewport } from '@/lib/types/board';

/*
 * The per-id in-memory backend the five map repositories funnel a demo map tree through. A map is a
 * persist-then-resync surface like the board - the store writes the repository and re-reads the node
 * FROM it - so a no-op-writes adapter would reload an empty map. Instead this owns the whole aggregate
 * (nodes + regions + pins) for a demo map tree: the repositories route every read AND write for a demo
 * id here, touching Dexie for NOTHING. Real gestures and undo work exactly as on a real map; the whole
 * tree is discarded on teardown.
 *
 * NODE ownership is by the sentinel PREFIX (`isDemoId`): a demo node id can NEVER reach Dexie, whether
 * or not the aggregate is installed - so a write that fires after teardown lands on a graceful in-memory
 * no-op rather than leaking a ghost row. REGION and PIN ids are plain cuids (minted at runtime), so a
 * prefix can't classify them; they are owned by a reverse index (regionId -> parent node, pinId -> node)
 * populated on install and on every routed put. A child map minted here (a fresh region's child) carries
 * the sentinel prefix, so its own writes route home too.
 *
 * A pure leaf: no store, no Dexie, no React, and crucially no import of the repositories it backs (which
 * import this) - only map types, the sentinel predicate, and two pure map utilities.
 */

/** The whole demo map tree installed by the seed: the root node, its descendants, and their rows. */
export interface DemoMapFixture {
   /** The root node plus every descendant node (exactly one has `parentMapId === null`). */
   maps: MapNode[];
   /** Every region authored on any node in `maps`. */
   regions: MapRegion[];
   /** Every pin on any node in `maps`. */
   pins: MapPin[];
}

/** Demo nodeId -> its row. */
const nodes = new Map<string, MapNode>();
/** Demo regionId -> its row. */
const regions = new Map<string, MapRegion>();
/** Demo pinId -> its row. */
const pins = new Map<string, MapPin>();
/** regionId -> owning node id, so the region-keyed repository functions (which carry no parent id) route. */
const regionOwner = new Map<string, string>();
/** pinId -> owning node id, so the pin-keyed repository functions (which carry no map id) route. */
const pinOwner = new Map<string, string>();

/** Default name for a freshly created child map, kept in step with `mapRegionRepository`'s (no import, to stay a leaf). */
const DEFAULT_CHILD_NAME = 'New area';

// ==================
//  Ownership predicates
// ==================

/** True for any demo node id (installed or not), so its writes can never fall through to Dexie. */
export function ownsNode(id: string): boolean {
   return isDemoId(id);
}

/** True only for a region currently held by the installed demo tree. */
export function ownsRegion(id: string): boolean {
   return regionOwner.has(id);
}

/** True only for a pin currently held by the installed demo tree. */
export function ownsPin(id: string): boolean {
   return pinOwner.has(id);
}

/** Whether a demo map tree is currently installed. */
export function isDemoMapInstalled(): boolean {
   return nodes.size > 0;
}

// ==================
//  Install / dispose
// ==================

/** Loads a demo map tree into the backend (read back through the routed repositories). */
export function installDemoMap(fixture: DemoMapFixture): void {
   for (const node of fixture.maps) nodes.set(node.id, structuredClone(node));
   for (const region of fixture.regions) {
      regions.set(region.id, structuredClone(region));
      regionOwner.set(region.id, region.parentMapId);
   }
   for (const pin of fixture.pins) {
      pins.set(pin.id, structuredClone(pin));
      pinOwner.set(pin.id, pin.mapId);
   }
}

/** Drops the demo map tree and forgets its rows. Idempotent. */
export function disposeDemoMap(): void {
   nodes.clear();
   regions.clear();
   pins.clear();
   regionOwner.clear();
   pinOwner.clear();
}

// ==================
//  Routed node functions - the demo half of each `mapRepository` export
// ==================
//
// Each mirrors its Dexie sibling's contract but reads/writes the in-memory aggregate. Returned values
// are `structuredClone`d across the boundary to match Dexie's detached-copy semantics (a caller mutating
// a returned row must not corrupt the backend). A write to an absent (disposed) id is a graceful no-op.

/** {@link import('@/lib/maps/mapRepository').getMap} for a demo node. */
export async function getMap(id: string): Promise<MapNode | undefined> {
   const node = nodes.get(id);
   return node ? structuredClone(node) : undefined;
}

/** {@link import('@/lib/maps/mapRepository').createMap} for a demo child node (prefixed id, never Dexie). */
export async function createMap(input?: { name?: string; parentMapId?: string | null }): Promise<MapNode> {
   const now = Date.now();
   const node: MapNode = {
      id: `${DEMO_ID_PREFIX}_map_${cuid()}`,
      parentMapId: input?.parentMapId ?? null,
      name: input?.name ?? 'New map',
      imageAssetHash: null,
      dims: null,
      viewport: null,
      order: now,
      createdAt: now,
      updatedAt: now,
   };
   nodes.set(node.id, node);
   return structuredClone(node);
}

/** Merges `patch` into a demo node's row, returning quietly when the row is absent. */
function patchNode(id: string, patch: Partial<MapNode>): void {
   const node = nodes.get(id);
   if (node) nodes.set(id, { ...node, ...patch });
}

/** {@link import('@/lib/maps/mapRepository').setMapImage} for a demo node (no asset store; clears the viewport). */
export async function setMapImage(
   id: string,
   input: { hash: string; dims: MapNode['dims']; tileset: MapTileset | null },
): Promise<MapNode | undefined> {
   patchNode(id, { imageAssetHash: input.hash, dims: input.dims, tileset: input.tileset, viewport: null, updatedAt: Date.now() });
   const node = nodes.get(id);
   return node ? structuredClone(node) : undefined;
}

/** {@link import('@/lib/maps/mapRepository').setMapTilesetStatus} for a demo node. */
export async function setMapTilesetStatus(id: string, status: MapTileset['status']): Promise<void> {
   const node = nodes.get(id);
   if (node?.tileset) nodes.set(id, { ...node, tileset: { ...node.tileset, status } });
}

/** {@link import('@/lib/maps/mapRepository').updateViewport} for a demo node (view state, no `updatedAt`). */
export async function updateViewport(id: string, viewport: Viewport): Promise<void> {
   patchNode(id, { viewport });
}

/** {@link import('@/lib/maps/mapRepository').updateAssembly} for a demo node. */
export async function updateAssembly(id: string, assembly: MapAssembly): Promise<void> {
   patchNode(id, { assembly, updatedAt: Date.now() });
}

/** {@link import('@/lib/maps/mapRepository').updatePaths} for a demo node. */
export async function updatePaths(id: string, paths: MapPath[]): Promise<void> {
   patchNode(id, { paths: structuredClone(paths), updatedAt: Date.now() });
}

/** {@link import('@/lib/maps/mapRepository').updateMeasurements} for a demo node. */
export async function updateMeasurements(id: string, measurements: MapMeasurement[]): Promise<void> {
   patchNode(id, { measurements: structuredClone(measurements), updatedAt: Date.now() });
}

/** {@link import('@/lib/maps/mapRepository').renameMap} for a demo node. */
export async function renameMap(id: string, name: string): Promise<void> {
   patchNode(id, { name, updatedAt: Date.now() });
}

/** {@link import('@/lib/maps/mapRepository').setMapScale} for a demo node. */
export async function setMapScale(id: string, scale: MapScale | null): Promise<void> {
   patchNode(id, { scale: scale ?? undefined, updatedAt: Date.now() });
}

/** {@link import('@/lib/maps/mapRepository').updateRootLegend} for a demo root node. */
export async function updateRootLegend(rootId: string, legend: QuickPinType[]): Promise<void> {
   patchNode(rootId, { legend: structuredClone(legend) });
}

/** {@link import('@/lib/maps/mapRepository').setMapChromeScale} for a demo node. */
export async function setMapChromeScale(id: string, chromeScalesWithZoom: boolean): Promise<void> {
   patchNode(id, { chromeScalesWithZoom, updatedAt: Date.now() });
}

/** {@link import('@/lib/maps/mapRepository').setMapViewLocked} for a demo root node. */
export async function setMapViewLocked(rootId: string, viewLocked: boolean): Promise<void> {
   patchNode(rootId, { viewLocked });
}

/** {@link import('@/lib/maps/mapRepository').reparentRoot} for a demo node. */
export async function reparentRoot(rootId: string, parentMapId: string | null): Promise<void> {
   patchNode(rootId, { parentMapId, updatedAt: Date.now() });
}

/** {@link import('@/lib/maps/mapRepository').deleteMap} for a demo node. Idempotent. */
export async function deleteMap(id: string): Promise<void> {
   nodes.delete(id);
}

/** {@link import('@/lib/maps/mapRepository').putMapNode} for a demo node. Idempotent. */
export async function putMapNode(node: MapNode): Promise<void> {
   if (!isDemoId(node.id)) return;
   nodes.set(node.id, structuredClone(node));
}

// ==================
//  Routed region functions - the demo half of each `mapRegionRepository` export
// ==================

/** {@link import('@/lib/maps/mapRegionRepository').getRegion} for a demo region. */
export async function getRegion(id: string): Promise<MapRegion | undefined> {
   const region = regions.get(id);
   return region ? structuredClone(region) : undefined;
}

/** {@link import('@/lib/maps/mapRegionRepository').listRegions} for a demo node's regions, oldest first. */
export async function listRegions(parentMapId: string): Promise<MapRegion[]> {
   return [...regions.values()]
      .filter((region) => region.parentMapId === parentMapId)
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((region) => structuredClone(region));
}

/** {@link import('@/lib/maps/mapRegionRepository').createRegionWithChild} for a demo node (child id prefixed). */
export async function createRegionWithChild(
   parentMapId: string,
   shape: RegionShape,
   transform: RegionTransform,
   label = '',
   color?: string,
): Promise<{ region: MapRegion; child: MapNode }> {
   const now = Date.now();
   const child: MapNode = {
      id: `${DEMO_ID_PREFIX}_map_${cuid()}`,
      parentMapId,
      name: DEFAULT_CHILD_NAME,
      imageAssetHash: null,
      dims: null,
      tileset: null,
      viewport: null,
      order: now,
      createdAt: now,
      updatedAt: now,
   };
   const region: MapRegion = {
      id: cuid(),
      parentMapId,
      target: { kind: 'owned', childMapId: child.id },
      shape: structuredClone(shape),
      transform: { ...transform },
      label,
      createdAt: now,
      updatedAt: now,
      ...(color ? { color } : {}),
   };
   nodes.set(child.id, child);
   regions.set(region.id, region);
   regionOwner.set(region.id, parentMapId);
   return { region: structuredClone(region), child: structuredClone(child) };
}

/** {@link import('@/lib/maps/mapRegionRepository').getRegionByChild} for a demo owned region. */
export async function getRegionByChild(childMapId: string): Promise<MapRegion | undefined> {
   for (const region of regions.values()) {
      if (region.target.kind === 'owned' && region.target.childMapId === childMapId) return structuredClone(region);
   }
   return undefined;
}

/** The region fields a routed patch may carry (mirrors the repository's patch surface). */
type RegionPatch = Partial<Pick<MapRegion, 'label' | 'body' | 'coverAssetHash' | 'color' | 'texture' | 'textureScale' | 'shape' | 'transform'>>;

/** {@link import('@/lib/maps/mapRegionRepository').updateRegion} for a demo region (clamps texture scale). */
export async function updateRegion(id: string, patch: RegionPatch): Promise<void> {
   const region = regions.get(id);
   if (!region) return;
   const clamped = patch.textureScale === undefined ? patch : { ...patch, textureScale: clampTextureScale(patch.textureScale) };
   regions.set(id, { ...region, ...structuredClone(clamped), updatedAt: Date.now() });
}

/** {@link import('@/lib/maps/mapRegionRepository').setRegionTarget} for a demo region. */
export async function setRegionTarget(id: string, target: RegionTarget): Promise<void> {
   const region = regions.get(id);
   if (region) regions.set(id, { ...region, target: structuredClone(target), updatedAt: Date.now() });
}

/** {@link import('@/lib/maps/mapRegionRepository').putRegionRow} for a demo region. Idempotent. */
export async function putRegionRow(region: MapRegion): Promise<void> {
   if (!isDemoId(region.parentMapId)) return;
   regions.set(region.id, structuredClone(region));
   regionOwner.set(region.id, region.parentMapId);
}

/** {@link import('@/lib/maps/mapRegionRepository').deleteRegionRow} for a demo region. Idempotent. */
export async function deleteRegionRow(id: string): Promise<void> {
   regions.delete(id);
   regionOwner.delete(id);
}

// ==================
//  Routed pin functions - the demo half of each `mapPinRepository` export
// ==================

/** {@link import('@/lib/maps/mapPinRepository').createPoi} for a demo node. */
export async function createPoi(input: { mapId: string; x: number; y: number; name: string; color?: string; icon?: string }): Promise<MapPoi> {
   const now = Date.now();
   const poi: MapPoi = {
      id: cuid(),
      mapId: input.mapId,
      kind: 'poi',
      x: input.x,
      y: input.y,
      name: input.name,
      order: now,
      createdAt: now,
      updatedAt: now,
      ...(input.color ? { color: input.color } : {}),
      ...(input.icon ? { icon: input.icon } : {}),
   };
   pins.set(poi.id, poi);
   pinOwner.set(poi.id, poi.mapId);
   return structuredClone(poi);
}

/** {@link import('@/lib/maps/mapPinRepository').createQuickPin} for a demo node. */
export async function createQuickPin(input: { mapId: string; legendKey: string; x: number; y: number }): Promise<MapQuickPin> {
   const now = Date.now();
   const pin: MapQuickPin = {
      id: cuid(),
      mapId: input.mapId,
      kind: 'quick',
      legendKey: input.legendKey,
      x: input.x,
      y: input.y,
      order: now,
      createdAt: now,
      updatedAt: now,
   };
   pins.set(pin.id, pin);
   pinOwner.set(pin.id, pin.mapId);
   return structuredClone(pin);
}

/** {@link import('@/lib/maps/mapPinRepository').getPin} for a demo pin. */
export async function getPin(id: string): Promise<MapPin | undefined> {
   const pin = pins.get(id);
   return pin ? structuredClone(pin) : undefined;
}

/** {@link import('@/lib/maps/mapPinRepository').listPins} for a demo node's pins, oldest first. */
export async function listPins(mapId: string): Promise<MapPin[]> {
   return [...pins.values()]
      .filter((pin) => pin.mapId === mapId)
      .sort((a, b) => a.order - b.order)
      .map((pin) => structuredClone(pin));
}

/** The demo quick-pin stamps of `legendKey` across `mapIds` (only the demo ids matter here). */
function demoQuickStampsOf(mapIds: string[], legendKey: string): MapQuickPin[] {
   const targets = new Set(mapIds);
   return [...pins.values()].filter((pin): pin is MapQuickPin => pin.kind === 'quick' && pin.legendKey === legendKey && targets.has(pin.mapId));
}

/** {@link import('@/lib/maps/mapPinRepository').countQuickPinsByLegendKey} for demo nodes. */
export async function countQuickPinsByLegendKey(mapIds: string[], legendKey: string): Promise<number> {
   return demoQuickStampsOf(mapIds, legendKey).length;
}

/** {@link import('@/lib/maps/mapPinRepository').listQuickPinsByLegendKey} for demo nodes. */
export async function listQuickPinsByLegendKey(mapIds: string[], legendKey: string): Promise<MapQuickPin[]> {
   return demoQuickStampsOf(mapIds, legendKey).map((pin) => structuredClone(pin));
}

/** {@link import('@/lib/maps/mapPinRepository').patchPin} for a demo pin. */
export async function patchPin(id: string, patch: Partial<MapPin>): Promise<void> {
   const pin = pins.get(id);
   if (pin) pins.set(id, { ...pin, ...structuredClone(patch), updatedAt: Date.now() } as MapPin);
}

/** {@link import('@/lib/maps/mapPinRepository').putPinRow} for a demo pin. Idempotent. */
export async function putPinRow(pin: MapPin): Promise<void> {
   if (!isDemoId(pin.mapId)) return;
   pins.set(pin.id, structuredClone(pin));
   pinOwner.set(pin.id, pin.mapId);
}

/** {@link import('@/lib/maps/mapPinRepository').deletePinRow} for a demo pin. Idempotent. */
export async function deletePinRow(id: string): Promise<void> {
   pins.delete(id);
   pinOwner.delete(id);
}

/** {@link import('@/lib/maps/mapPinRepository').deletePin} for a demo pin (demo pins carry no tag joins). */
export async function deletePin(id: string): Promise<void> {
   pins.delete(id);
   pinOwner.delete(id);
}

/** {@link import('@/lib/maps/mapPinRepository').restorePin} for a demo pin (assignments ignored: demo has none). */
export async function restorePin(pin: MapPin): Promise<void> {
   if (!isDemoId(pin.mapId)) return;
   pins.set(pin.id, structuredClone(pin));
   pinOwner.set(pin.id, pin.mapId);
}

/** {@link import('@/lib/maps/mapPinRepository').swapPinRow} for demo pins (delete one, put the other). */
export async function swapPinRow(deleteId: string, pin: MapPin): Promise<void> {
   pins.delete(deleteId);
   pinOwner.delete(deleteId);
   pins.set(pin.id, structuredClone(pin));
   pinOwner.set(pin.id, pin.mapId);
}

/** {@link import('@/lib/maps/mapPinRepository').deleteQuickPinTypeCascade} for a demo tree. */
export async function deleteQuickPinTypeCascade(rootId: string, key: string, mapIds: string[]): Promise<void> {
   const root = nodes.get(rootId);
   if (root) nodes.set(rootId, { ...root, legend: (root.legend ?? []).filter((type) => type.key !== key) });
   for (const stamp of demoQuickStampsOf(mapIds, key)) {
      pins.delete(stamp.id);
      pinOwner.delete(stamp.id);
   }
}

/** {@link import('@/lib/maps/mapPinRepository').restoreQuickPinType} for a demo tree (re-inserts the type + stamps). */
export async function restoreQuickPinType(rootId: string, type: QuickPinType, index: number, stamps: MapQuickPin[]): Promise<void> {
   const root = nodes.get(rootId);
   if (root) {
      const legend = [...(root.legend ?? [])];
      legend.splice(Math.min(Math.max(index, 0), legend.length), 0, structuredClone(type));
      nodes.set(rootId, { ...root, legend });
   }
   for (const stamp of stamps) {
      pins.set(stamp.id, structuredClone(stamp));
      pinOwner.set(stamp.id, stamp.mapId);
   }
}

// ==================
//  Routed cascade functions - the demo half of each `mapCascade` export
// ==================
//
// `mapCascade` reads/writes `db.maps`/`db.mapRegions`/`db.mapPins` DIRECTLY (bulk ops, not the routed
// leaf writers), so a demo region-delete undo/redo or a demo subtree scan would otherwise bypass this
// backend and touch real Dexie. These service the demo half in memory. A demo tree never spans into real
// Dexie (a demo child always carries the sentinel prefix), so a scan that starts at a demo root stays here
// entirely. Demo places carry no tag joins, so the region-subtree snapshot has no assignments.

/** A demo region subtree capture (delete-undo): the region, its child subtree rows. No tag joins (demo has none). */
export interface DemoRegionSubtree {
   region: MapRegion;
   maps: MapNode[];
   regions: MapRegion[];
   pins: MapPin[];
}

/** Collects `rootId` and every descendant node id by walking `parentMapId` in memory. */
function subtreeIdsOf(rootId: string): string[] {
   const collected = [rootId];
   let frontier = [rootId];
   while (frontier.length > 0) {
      const parents = new Set(frontier);
      const children = [...nodes.values()].filter((node) => node.parentMapId !== null && parents.has(node.parentMapId)).map((node) => node.id);
      const fresh = children.filter((id) => !collected.includes(id));
      collected.push(...fresh);
      frontier = fresh;
   }
   return collected;
}

/** {@link import('@/lib/maps/mapCascade').collectSubtreeMapIds} for a demo subtree. */
export async function collectSubtreeMapIds(rootId: string): Promise<string[]> {
   return subtreeIdsOf(rootId);
}

/** {@link import('@/lib/maps/mapCascade').deleteMapSubtree} for a demo subtree. Idempotent. */
export async function deleteMapSubtree(rootId: string): Promise<void> {
   const ids = new Set(subtreeIdsOf(rootId));
   for (const [id, region] of regions) {
      if (ids.has(region.parentMapId)) {
         regions.delete(id);
         regionOwner.delete(id);
      }
   }
   for (const [id, pin] of pins) {
      if (ids.has(pin.mapId)) {
         pins.delete(id);
         pinOwner.delete(id);
      }
   }
   for (const id of ids) nodes.delete(id);
}

/** {@link import('@/lib/maps/mapCascade').isMapSubtreeEmpty} for a demo subtree. */
export async function isMapSubtreeEmpty(rootId: string): Promise<boolean> {
   const ids = subtreeIdsOf(rootId);
   const idSet = new Set(ids);
   if (ids.some((id) => { const node = nodes.get(id); return !!node && (!!node.imageAssetHash || !!node.assembly); })) return false;
   for (const region of regions.values()) if (idSet.has(region.parentMapId)) return false;
   for (const pin of pins.values()) if (idSet.has(pin.mapId)) return false;
   return true;
}

/** {@link import('@/lib/maps/mapCascade').deleteRegionAndChild} for a demo region. Idempotent. */
export async function deleteRegionAndChild(regionId: string): Promise<void> {
   const region = regions.get(regionId);
   if (!region) return;
   if (region.target.kind === 'owned') await deleteMapSubtree(region.target.childMapId);
   regions.delete(regionId);
   regionOwner.delete(regionId);
}

/** {@link import('@/lib/maps/mapCascade').snapshotRegionSubtree} for a demo region (no tag joins). */
export async function snapshotRegionSubtree(regionId: string): Promise<DemoRegionSubtree | null> {
   const region = regions.get(regionId);
   if (!region) return null;
   if (region.target.kind !== 'owned') return { region: structuredClone(region), maps: [], regions: [], pins: [] };
   const idSet = new Set(subtreeIdsOf(region.target.childMapId));
   const subMaps = [...nodes.values()].filter((node) => idSet.has(node.id)).map((node) => structuredClone(node));
   const subRegions = [...regions.values()].filter((entry) => idSet.has(entry.parentMapId)).map((entry) => structuredClone(entry));
   const subPins = [...pins.values()].filter((pin) => idSet.has(pin.mapId)).map((pin) => structuredClone(pin));
   return { region: structuredClone(region), maps: subMaps, regions: subRegions, pins: subPins };
}

/** {@link import('@/lib/maps/mapCascade').restoreRegionSubtree} for a demo region subtree. Id-stable. Idempotent. */
export async function restoreRegionSubtree(snapshot: DemoRegionSubtree): Promise<void> {
   for (const node of snapshot.maps) nodes.set(node.id, structuredClone(node));
   for (const region of snapshot.regions) {
      regions.set(region.id, structuredClone(region));
      regionOwner.set(region.id, region.parentMapId);
   }
   regions.set(snapshot.region.id, structuredClone(snapshot.region));
   regionOwner.set(snapshot.region.id, snapshot.region.parentMapId);
   for (const pin of snapshot.pins) {
      pins.set(pin.id, structuredClone(pin));
      pinOwner.set(pin.id, pin.mapId);
   }
}
