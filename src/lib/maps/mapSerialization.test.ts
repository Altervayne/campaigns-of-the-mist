// -- Test Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Under Test --
import { normalizeFullMap, InvalidFullMapError } from './normalizeFullMap';
import { reIdMapTree } from './reIdMapTree';
import { importMapTree } from './mapImport';
import { cloneMapSubtree } from './mapClone';
import { snapshotMapSubtree, replaceMapSubtree, writeMapSubtree } from './mapCascade';
import { collectMapImageHashesFromTree, collectSharedAssetIdsFromTree } from './mapAssetCollect';

// -- Data Layer Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { collectReferencedMapHashes } from './collectReferencedMapHashes';
import { collectReferencedAssetHashes } from '@/lib/assets/collectReferencedAssetHashes';

// -- Type Imports --
import type { FullMap, MapNode, MapPoi, MapQuickPin, MapRegion } from '@/lib/types/map';

/*
 * FULL_MAP serialization: normalize (invariant guard + tile reset), tree-aware re-id (references + intra-tree
 * portals), import/clone/update-in-place persistence, and the asset-GC reference guarantees. Runs on
 * fake-indexeddb. Trees are built as plain objects (no DOM download/upload) so the pure transforms and the repo
 * writes are both exercised directly.
 */

const T = 1_000;

function node(id: string, parentMapId: string | null, extra: Partial<MapNode> = {}): MapNode {
   return {
      id,
      parentMapId,
      name: id,
      imageAssetHash: `img-${id}`,
      dims: { width: 100, height: 100 },
      viewport: null,
      order: T,
      createdAt: T,
      updatedAt: T,
      ...extra,
   };
}

function region(id: string, parentMapId: string, childMapId: string, extra: Partial<MapRegion> = {}): MapRegion {
   return {
      id,
      parentMapId,
      target: { kind: 'owned', childMapId },
      shape: { kind: 'rect' },
      transform: { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 },
      label: id,
      createdAt: T,
      updatedAt: T,
      ...extra,
   };
}

function linkRegion(id: string, parentMapId: string, mapId: string, extra: Partial<MapRegion> = {}): MapRegion {
   return {
      id,
      parentMapId,
      target: { kind: 'link', mapId },
      shape: { kind: 'rect' },
      transform: { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 },
      label: id,
      createdAt: T,
      updatedAt: T,
      ...extra,
   };
}

function poi(id: string, mapId: string, extra: Partial<MapPoi> = {}): MapPoi {
   return { id, mapId, kind: 'poi', x: 1, y: 1, name: id, order: T, createdAt: T, updatedAt: T, ...extra };
}

function quick(id: string, mapId: string, legendKey: string): MapQuickPin {
   return { id, mapId, kind: 'quick', legendKey, x: 2, y: 2, order: T, createdAt: T, updatedAt: T };
}

/** A two-node tree: root 'r' with a region opening child 'c', a POI that links into 'c' and to an external map, a quick stamp, and a legend. */
function sampleTree(): FullMap {
   const root = node('r', null, {
      name: 'Sample',
      legend: [{ key: 'lk', shape: 'dot', color: '#fff', label: 'Camp' }],
      assembly: { images: [{ id: 'layer1', assetHash: 'layer-hash', dims: { width: 50, height: 50 }, x: 0, y: 0, scale: 1, rotation: 0, z: 0 }] },
      tileset: { tileSize: 256, cols: 2, rows: 2, overview: { width: 64, height: 64 }, status: 'ready' },
   });
   const child = node('c', 'r');
   const reg = region('reg', 'r', 'c', {
      coverAssetHash: 'cover-reg',
      body: 'Down into [the vault](cotm://map/c).',
   });
   const p = poi('p', 'r', {
      coverAssetHash: 'cover-poi',
      target: 'cotm://map/c',
      body: 'Jump [inside](cotm://map/c) or [away](cotm://map/stranger).',
   });
   const q = quick('q', 'r', 'lk');
   return { rootId: 'r', name: 'Sample', maps: [root, child], regions: [reg], pins: [p, q] };
}

async function clearMapTables(): Promise<void> {
   await drawerDatabase.maps.clear();
   await drawerDatabase.mapRegions.clear();
   await drawerDatabase.mapPins.clear();
   await drawerDatabase.items.clear();
   await drawerDatabase.tagAssignments.clear();
}

beforeEach(clearMapTables);

describe('normalizeFullMap', () => {
   it('accepts exactly one root and resets every tileset status to pending', () => {
      const out = normalizeFullMap(sampleTree());
      expect(out.maps.filter((m) => m.parentMapId === null)).toHaveLength(1);
      expect(out.maps.find((m) => m.id === 'r')?.tileset?.status).toBe('pending');
   });

   it('throws on zero or multiple roots', () => {
      const twoRoots: FullMap = { rootId: 'r', name: 'x', maps: [node('r', null), node('r2', null)], regions: [], pins: [] };
      expect(() => normalizeFullMap(twoRoots)).toThrow(InvalidFullMapError);
      const noRoot: FullMap = { rootId: 'r', name: 'x', maps: [node('r', 'ghost')], regions: [], pins: [] };
      expect(() => normalizeFullMap(noRoot)).toThrow(InvalidFullMapError);
   });

   it('drops a region whose child is outside the tree and a pin on a missing node', () => {
      const tree = sampleTree();
      tree.regions.push(region('orphanReg', 'r', 'ghost'));
      tree.pins.push(poi('orphanPin', 'ghost'));
      const out = normalizeFullMap(tree);
      expect(out.regions.map((r) => r.id)).toEqual(['reg']);
      expect(out.pins.map((p) => p.id)).toEqual(['p', 'q']);
   });

   it('keeps a link region whose target root is outside the tree (external by design)', () => {
      const tree = sampleTree();
      tree.regions.push(linkRegion('lreg', 'r', 'external-root'));
      const out = normalizeFullMap(tree);
      expect(out.regions.map((r) => r.id)).toEqual(['reg', 'lreg']);
      expect(out.regions.find((r) => r.id === 'lreg')?.target).toEqual({ kind: 'link', mapId: 'external-root' });
   });

   it('upgrades a legacy region row (bare childMapId, no target) to an owned target', () => {
      const tree = sampleTree();
      const legacy = { ...region('legacy', 'r', 'c'), target: undefined, childMapId: 'c' } as unknown as MapRegion;
      tree.regions = [legacy];
      const out = normalizeFullMap(tree);
      expect(out.regions[0].target).toEqual({ kind: 'owned', childMapId: 'c' });
   });
});

describe('reIdMapTree', () => {
   it('mints fresh ids while keeping parent/child/mapId links resolving within the tree', () => {
      const out = reIdMapTree(normalizeFullMap(sampleTree()));
      const ids = new Set(out.maps.map((m) => m.id));
      expect(ids.has('r')).toBe(false);
      expect(ids.has('c')).toBe(false);

      const roots = out.maps.filter((m) => m.parentMapId === null);
      expect(roots).toHaveLength(1);
      const newRoot = roots[0];
      const newChild = out.maps.find((m) => m.parentMapId === newRoot.id)!;
      expect(newChild).toBeDefined();

      const reg = out.regions[0];
      expect(reg.parentMapId).toBe(newRoot.id);
      expect(reg.target).toEqual({ kind: 'owned', childMapId: newChild.id }); // region <-> child 1:1 preserved
      expect(out.pins.every((p) => ids.has(p.mapId))).toBe(true);
   });

   it('rewrites within-tree map portals and leaves external ones untouched', () => {
      const out = reIdMapTree(normalizeFullMap(sampleTree()));
      const newChildId = out.maps.find((m) => m.parentMapId !== null)!.id;
      const p = out.pins.find((pin): pin is MapPoi => pin.kind === 'poi')!;
      expect(p.target).toBe(`cotm://map/${newChildId}`);
      expect(p.body).toContain(`cotm://map/${newChildId}`);
      expect(p.body).toContain('cotm://map/stranger'); // external inbound ref left for repair
      expect(out.regions[0].body).toBe(`Down into [the vault](cotm://map/${newChildId}).`);
   });

   it('remaps an owned child but leaves a link region\'s external mapId unmapped', () => {
      const tree = sampleTree();
      tree.regions.push(linkRegion('lreg', 'r', 'external-root'));
      const out = reIdMapTree(normalizeFullMap(tree));
      const newChildId = out.maps.find((m) => m.parentMapId !== null)!.id;
      expect(out.regions.find((r) => r.target.kind === 'owned')?.target).toEqual({ kind: 'owned', childMapId: newChildId });
      expect(out.regions.find((r) => r.target.kind === 'link')?.target).toEqual({ kind: 'link', mapId: 'external-root' });
   });

   it('leaves legend keys and a quick stamp legendKey unchanged', () => {
      const out = reIdMapTree(normalizeFullMap(sampleTree()));
      expect(out.maps.find((m) => m.parentMapId === null)?.legend?.[0].key).toBe('lk');
      const q = out.pins.find((pin): pin is MapQuickPin => pin.kind === 'quick')!;
      expect(q.legendKey).toBe('lk');
   });

   it('honors forcedRootId: root id preserved, descendants re-id\'d', () => {
      const out = reIdMapTree(normalizeFullMap(sampleTree()), { forcedRootId: 'kept-root' });
      const root = out.maps.find((m) => m.parentMapId === null)!;
      expect(root.id).toBe('kept-root');
      expect(out.rootId).toBe('kept-root');
      expect(out.maps.find((m) => m.parentMapId !== null)!.id).not.toBe('c');
   });
});

describe('importMapTree', () => {
   it('persists a fresh tree, mints a MAP drawer item, and resets tileset status', async () => {
      const rootId = await importMapTree(sampleTree());

      const root = await drawerDatabase.maps.get(rootId);
      expect(root?.parentMapId).toBeNull();
      expect(root?.tileset?.status).toBe('pending');
      expect(rootId).not.toBe('r'); // fresh id

      const children = await drawerDatabase.maps.where('parentMapId').equals(rootId).toArray();
      expect(children).toHaveLength(1);
      const regions = await drawerDatabase.mapRegions.where('parentMapId').equals(rootId).toArray();
      expect(regions[0].target).toEqual({ kind: 'owned', childMapId: children[0].id });
      const pins = await drawerDatabase.mapPins.where('mapId').equals(rootId).toArray();
      expect(pins).toHaveLength(2);

      expect((await getMapItemIdMap()).get(rootId)).toBeDefined();
   });

   it('registers imported node + layer hashes with the map GC and covers with the shared GC', async () => {
      const rootId = await importMapTree(sampleTree());
      const referencedMap = await collectReferencedMapHashes();
      const childId = (await drawerDatabase.maps.where('parentMapId').equals(rootId).toArray())[0].id;
      expect(referencedMap.has(`img-r`)).toBe(true);      // root background (verbatim hash travels)
      expect(referencedMap.has(`img-c`)).toBe(true);      // child background
      expect(referencedMap.has('layer-hash')).toBe(true); // assembly layer source
      expect(childId).toBeDefined();

      const referencedShared = await collectReferencedAssetHashes();
      expect(referencedShared.has('cover-reg')).toBe(true);
      expect(referencedShared.has('cover-poi')).toBe(true);
   });
});

describe('collect helpers', () => {
   it('collectMapImageHashesFromTree folds backgrounds + assembly layers', () => {
      expect(collectMapImageHashesFromTree(sampleTree())).toEqual(new Set(['img-r', 'img-c', 'layer-hash']));
   });

   it('collectSharedAssetIdsFromTree folds region/POI covers', () => {
      const ids = collectSharedAssetIdsFromTree(sampleTree());
      expect(ids.has('cover-reg')).toBe(true);
      expect(ids.has('cover-poi')).toBe(true);
   });
});

describe('cloneMapSubtree', () => {
   it('deep-copies to fresh ids with a " (copy)" name, both trees coexisting', async () => {
      const originalRoot = await importMapTree(sampleTree());
      const cloneRoot = await cloneMapSubtree(originalRoot, null);

      expect(cloneRoot).not.toBe(originalRoot);
      expect((await drawerDatabase.maps.get(originalRoot))).toBeDefined(); // original untouched
      expect((await drawerDatabase.maps.get(cloneRoot))?.name).toBe('Sample (copy)');
      // Each tree has its own child node.
      const origChild = await drawerDatabase.maps.where('parentMapId').equals(originalRoot).toArray();
      const cloneChild = await drawerDatabase.maps.where('parentMapId').equals(cloneRoot).toArray();
      expect(origChild[0].id).not.toBe(cloneChild[0].id);
      expect((await getMapItemIdMap()).get(cloneRoot)).toBeDefined();
   });
});

describe('update-in-place', () => {
   it('preserves the root id, re-ids descendants, and keeps the old subtree restorable', async () => {
      const rootId = await importMapTree(sampleTree());
      const oldChildId = (await drawerDatabase.maps.where('parentMapId').equals(rootId).toArray())[0].id;
      const old = await snapshotMapSubtree(rootId);
      expect(old).not.toBeNull();

      // A different file tree (fresh ids of its own) replaces the open one in place.
      const fileTree = sampleTree();
      fileTree.maps[0] = node('fileRoot', null, { imageAssetHash: 'img-new-root' });
      fileTree.maps[1] = node('fileChild', 'fileRoot', { imageAssetHash: 'img-new-child' });
      fileTree.regions = [region('fileReg', 'fileRoot', 'fileChild')];
      fileTree.pins = [poi('filePoi', 'fileRoot', { target: 'cotm://map/fileChild' })];
      fileTree.rootId = 'fileRoot';

      const reIded = reIdMapTree(normalizeFullMap(fileTree), { forcedRootId: rootId });
      const newRoot = reIded.maps.find((m) => m.parentMapId === null)!;
      newRoot.order = old!.maps.find((m) => m.id === rootId)!.order;
      await replaceMapSubtree(rootId, reIded);

      // Root id preserved; the old child is gone; a fresh descendant exists.
      expect(await drawerDatabase.maps.get(rootId)).toBeDefined();
      expect(await drawerDatabase.maps.get(oldChildId)).toBeUndefined();
      const newChild = await drawerDatabase.maps.where('parentMapId').equals(rootId).toArray();
      expect(newChild).toHaveLength(1);
      expect(newChild[0].id).not.toBe(oldChildId);

      // The new tree's hashes are referenced; the old child's is not.
      const referenced = await collectReferencedMapHashes();
      expect(referenced.has('img-new-child')).toBe(true);
      expect(referenced.has('img-c')).toBe(false);

      // Restore the retained snapshot: the original child returns.
      await replaceMapSubtree(rootId, old!);
      expect(await drawerDatabase.maps.get(oldChildId)).toBeDefined();
      const restoredReferenced = await collectReferencedMapHashes();
      expect(restoredReferenced.has('img-c')).toBe(true);
      expect(restoredReferenced.has('img-new-child')).toBe(false);
   });
});

describe('snapshot/write round-trip', () => {
   it('writeMapSubtree then snapshotMapSubtree returns the same rows', async () => {
      const tree = reIdMapTree(normalizeFullMap(sampleTree()));
      await writeMapSubtree(tree);
      const rootId = tree.maps.find((m) => m.parentMapId === null)!.id;
      const snap = await snapshotMapSubtree(rootId);
      expect(snap?.maps).toHaveLength(2);
      expect(snap?.regions).toHaveLength(1);
      expect(snap?.pins).toHaveLength(2);
   });

   it('snapshotMapSubtree returns null for an absent root', async () => {
      expect(await snapshotMapSubtree('nope')).toBeNull();
   });
});
