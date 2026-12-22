// -- Library Imports --
import cuid from 'cuid';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { storeMapAsset } from './mapAssetRepository';
import * as demoMapBackend from '@/lib/tutorial/demo/demoMapBackend';

// -- Type Imports --
import type { MapAssembly, MapDims, MapMeasurement, MapNode, MapPath, MapScale, MapTileset, QuickPinType } from '@/lib/types/map';
import type { Viewport } from '@/lib/types/board';

/*
 * Framework-agnostic data-access layer for map nodes. Pure persistence: no React, no zustand, no
 * toasts, no console. A node persists inline in one `maps` row (no sub-tables yet); nothing outside
 * this module touches `db.maps`. Mirrors the pdf/note repositories' create / load / patch / delete
 * surface. Image bytes are content-addressed in `mapAssets`; a node holds only the hash + dims.
 *
 * A demo node id (the sentinel prefix) routes to the tutorial engine's per-id in-memory backend, which
 * touches Dexie for NOTHING, while every real id is unchanged - so a demo map does/undoes in memory and
 * persists nowhere. Demo nodes never enter `db.maps`, so the listers exclude them inherently.
 */

/** Default name for a freshly created map, until a rename UI exists. */
const DEFAULT_MAP_NAME = 'New map';

/** Creates a fresh root map row and returns it. `parentMapId` is null in B1 (every map is a root). */
export async function createMap(input?: { name?: string; parentMapId?: string | null }): Promise<MapNode> {
   if (input?.parentMapId != null && demoMapBackend.ownsNode(input.parentMapId)) return demoMapBackend.createMap(input);
   const now = Date.now();
   const node: MapNode = {
      id: cuid(),
      parentMapId: input?.parentMapId ?? null,
      name: input?.name ?? DEFAULT_MAP_NAME,
      imageAssetHash: null,
      dims: null,
      viewport: null,
      order: now,
      createdAt: now,
      updatedAt: now,
   };
   await db.maps.add(node);
   return node;
}

/** Loads a map node by id, or `undefined` when it does not exist. */
export function getMap(id: string): Promise<MapNode | undefined> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.getMap(id);
   return db.maps.get(id);
}

/**
 * Lists every root map (no parent), ordered by `order` ascending. Filters the full table rather than
 * an index query: IndexedDB cannot index a `null` key, so root rows are absent from the `parentMapId`
 * index (which still serves child lookups by a real parent id). Runs rarely, so the full read is fine.
 */
export async function listRootMaps(): Promise<MapNode[]> {
   const all = await db.maps.toArray();
   return all.filter((node) => node.parentMapId === null).sort((a, b) => a.order - b.order);
}

/**
 * Imports an image onto a map: stores the raw bytes in `mapAssets` (dedup-aware) and points the node
 * at the resulting hash with its natural dimensions, clearing any saved viewport so the next open
 * fits the new image. `tileset` is the pending tile plan for an oversized image, or `null` for a
 * common-case single-texture map. A no-op when the row is absent (idempotent). Returns the updated node.
 */
export async function setMapImage(
   id: string,
   input: { hash: string; blob: Blob; mime: string; dims: MapDims; tileset: MapTileset | null },
): Promise<MapNode | undefined> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.setMapImage(id, { hash: input.hash, dims: input.dims, tileset: input.tileset });
   await storeMapAsset({
      hash: input.hash,
      blob: input.blob,
      mime: input.mime,
      width: input.dims.width,
      height: input.dims.height,
      byteSize: input.blob.size,
   });
   await db.maps.update(id, {
      imageAssetHash: input.hash,
      dims: input.dims,
      tileset: input.tileset,
      viewport: null,
      updatedAt: Date.now(),
   });
   return db.maps.get(id);
}

/**
 * Updates an oversized map's tile-generation status. View/derived state, so it leaves `updatedAt` alone.
 * A no-op when the row is absent, or when it carries no tileset (a single-image map).
 */
export async function setMapTilesetStatus(id: string, status: MapTileset['status']): Promise<void> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.setMapTilesetStatus(id, status);
   const node = await db.maps.get(id);
   if (!node?.tileset) return;
   await db.maps.update(id, { tileset: { ...node.tileset, status } });
}

/**
 * Persists the camera onto a map row, out of band from any other edit. View state, so it leaves
 * `updatedAt` alone (mirrors the board's viewport save). A missing row is a no-op (a close may have
 * reaped it).
 */
export async function updateViewport(id: string, viewport: Viewport): Promise<void> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.updateViewport(id, viewport);
   await db.maps.update(id, { viewport });
}

/**
 * Resolves once the map writes already handed to the database have settled, because a read waits for every
 * earlier write to the tables it covers. Never rejects: `false` means the read itself failed.
 */
export async function waitForMapWrites(): Promise<boolean> {
   try {
      await db.transaction('r', [db.maps, db.mapRegions, db.mapPins], () => db.maps.count());
      return true;
   } catch (error) {
      console.error('Waiting for map writes failed:', error);
      return false;
   }
}

/**
 * Persists a node's re-editable assembly (its source layers). The bake sets the node's image separately;
 * this only rewrites the source metadata (no blobs - layer bytes live in `mapAssets`). Refreshes
 * `updatedAt`. A no-op when the row is absent.
 */
export async function updateAssembly(id: string, assembly: MapAssembly): Promise<void> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.updateAssembly(id, assembly);
   await db.maps.update(id, { assembly, updatedAt: Date.now() });
}

/**
 * Persists a node's saved measured routes, refreshing `updatedAt`. Paths reference no assets, so this only
 * rewrites the node field (mirrors `updateAssembly`). A no-op when the row is absent.
 */
export async function updatePaths(id: string, paths: MapPath[]): Promise<void> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.updatePaths(id, paths);
   await db.maps.update(id, { paths, updatedAt: Date.now() });
}

/**
 * Persists a node's saved measurements (rulers + compasses), refreshing `updatedAt`. Measurements reference no
 * assets, so this only rewrites the node field (mirrors `updatePaths`). A no-op when the row is absent.
 */
export async function updateMeasurements(id: string, measurements: MapMeasurement[]): Promise<void> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.updateMeasurements(id, measurements);
   await db.maps.update(id, { measurements, updatedAt: Date.now() });
}

/** Renames a map, refreshing `updatedAt`. A no-op when the row is absent. */
export async function renameMap(id: string, name: string): Promise<void> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.renameMap(id, name);
   await db.maps.update(id, { name, updatedAt: Date.now() });
}

/**
 * Sets (or clears with `null`) a node's real-world scale, refreshing `updatedAt`. A direct write, never
 * routed through undo. A no-op when the row is absent.
 */
export async function setMapScale(id: string, scale: MapScale | null): Promise<void> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.setMapScale(id, scale);
   await db.maps.update(id, { scale: scale ?? undefined, updatedAt: Date.now() });
}

/**
 * Writes the quick-pin legend onto a tree's ROOT node (the one node that holds it). View/library state, so
 * it leaves `updatedAt` alone. A no-op when the row is absent.
 */
export async function updateRootLegend(rootId: string, legend: QuickPinType[]): Promise<void> {
   if (demoMapBackend.ownsNode(rootId)) return demoMapBackend.updateRootLegend(rootId, legend);
   await db.maps.update(rootId, { legend });
}

/**
 * Sets a node's "scale chrome with zoom" display preference, refreshing `updatedAt`. A direct write, never
 * routed through undo (mirrors {@link setMapScale}). A no-op when the row is absent.
 */
export async function setMapChromeScale(id: string, chromeScalesWithZoom: boolean): Promise<void> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.setMapChromeScale(id, chromeScalesWithZoom);
   await db.maps.update(id, { chromeScalesWithZoom, updatedAt: Date.now() });
}

/**
 * Sets a tree's view-lock mode on its ROOT node (the one node that holds it), shared tree-wide. A view
 * preference, never routed through undo. View/library state, so it leaves `updatedAt` alone (mirrors
 * {@link updateRootLegend}). A no-op when the row is absent.
 */
export async function setMapViewLocked(rootId: string, viewLocked: boolean): Promise<void> {
   if (demoMapBackend.ownsNode(rootId)) return demoMapBackend.setMapViewLocked(rootId, viewLocked);
   await db.maps.update(rootId, { viewLocked });
}

/**
 * Repoints a subtree ROOT to a new parent (or `null` to promote it to a top-level map), refreshing `updatedAt`.
 * A move, not a copy: ids are kept and descendants keep their own `parentMapId`, so the whole subtree rides along.
 * A no-op when the row is absent.
 */
export async function reparentRoot(rootId: string, parentMapId: string | null): Promise<void> {
   if (demoMapBackend.ownsNode(rootId)) return demoMapBackend.reparentRoot(rootId, parentMapId);
   await db.maps.update(rootId, { parentMapId, updatedAt: Date.now() });
}

/** Deletes a map. Idempotent: deleting an absent id is a no-op. */
export async function deleteMap(id: string): Promise<void> {
   if (demoMapBackend.ownsNode(id)) return demoMapBackend.deleteMap(id);
   await db.maps.delete(id);
}

/** Puts a map node row verbatim (no id minting), for a reversible create's redo. Idempotent. */
export async function putMapNode(node: MapNode): Promise<void> {
   if (demoMapBackend.ownsNode(node.id)) return demoMapBackend.putMapNode(node);
   await db.maps.put(node);
}

/**
 * Walks `parentMapId` from `nodeId` up to its root, returning the ancestor chain ROOT-first (the last entry
 * is `nodeId` itself), or `null` when the node is absent. A deep-link (`cotm://map/<nodeId>`) uses this to
 * find the tree's root to open its tab, and to seed the descent trail down to the node. A broken parent link
 * (a missing ancestor) stops the walk and returns what was reached, so a partially-orphaned node still opens.
 * A cycle guard caps the walk at a generous depth so a corrupt back-link can never spin forever.
 */
export async function getMapAncestry(nodeId: string): Promise<MapNode[] | null> {
   const node = await getMap(nodeId);
   if (!node) return null;
   const chain: MapNode[] = [node];
   const seen = new Set<string>([node.id]);
   let parentId = node.parentMapId;
   while (parentId && !seen.has(parentId) && chain.length < 64) {
      const parent = await getMap(parentId);
      if (!parent) break;
      chain.unshift(parent);
      seen.add(parent.id);
      parentId = parent.parentMapId;
   }
   return chain;
}

/**
 * Lists EVERY map node, for the asset GC's reference scan (a map's image would be reclaimed if the
 * sweep never saw its `imageAssetHash`). Reads the whole `maps` table; the sweep runs rarely, so the
 * full read is fine.
 */
export function listAllMaps(): Promise<MapNode[]> {
   return db.maps.toArray();
}

/** Deletes every map row (powers "Reset app"), mirroring `clearAllPdfs`. */
export async function clearAllMaps(): Promise<void> {
   await db.maps.clear();
}
