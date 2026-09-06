// -- Data Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { deleteItem, getItem } from '@/lib/drawer/drawerRepository';

// -- Map Data Imports --
import { getRegion, putRegionRow, setRegionTarget } from './mapRegionRepository';
import { getMap, getMapAncestry, putMapNode, reparentRoot, setMapViewLocked, updateRootLegend } from './mapRepository';
import { deleteMapSubtree, isMapSubtreeEmpty, restoreRegionSubtree, snapshotRegionSubtree } from './mapCascade';
import { mintMapDrawerItem, reloadDrawerIfOpen } from './mapDrawerItem';
import { wouldLinkCycle } from './mapCycle';
import { MapLinkCycleError, MapLinkReapNotConfirmedError, MapRepositoryError } from './mapErrors';

/*
 * The two region -> map topology ops: EXTRACT (promote a region's owned child subtree to a standalone top-level
 * map and repoint the region to it as a link) and LINK (point a region at an existing standalone map). Both are
 * retained-snapshot operations - reversible through an `undo` closure the caller wires to a toast, not the
 * per-node command engine, since they cross tree + drawer boundaries the engine does not cover. Orchestrators
 * over the repositories + cascade; the atomic writes go through those primitives (mirrors `rePointOps`).
 */

/** The outcome of an extract: the promoted map's new root id (=== the former child id) and its reversal. */
export interface ExtractResult {
   /** The former owned child, now a standalone root map. */
   newRootId: string;
   /** Reverses the extract: strips the minted drawer item, re-parents the child, restores the owned target. */
   undo: () => Promise<void>;
}

/** The outcome of a link: whether it reaped a non-empty owned child (destructive), and its reversal. */
export interface LinkResult {
   /** True when the region previously owned a NON-EMPTY child that was reaped (a destructive re-link). */
   reapedNonEmpty: boolean;
   /** Reverses the link: restores any reaped child subtree and the region's prior target. */
   undo: () => Promise<void>;
}

/** Options for {@link linkMapToRegion}. */
export interface LinkOptions {
   /** Confirms reaping a non-empty owned child; without it a destructive re-link throws {@link MapLinkReapNotConfirmedError}. */
   confirmReap?: boolean;
}

/**
 * Promotes region `regionId`'s owned child subtree to a standalone top-level map and repoints the region to it as
 * a link. A move, not a copy: ids and image hashes are kept, so `cotm://map/<child>` still resolves and no asset
 * reap window opens. The promoted root inherits the ancestor root's legend + view-lock (its subtree's quick-pin
 * stamps keep their styles, and it opens in the mode its tree used) and gets its own drawer item in
 * `parentFolderId`. Throws when the region is absent or is not an owned region. Extract cannot loop, so no cycle
 * check is needed.
 */
export async function extractRegionSubmap(regionId: string, parentFolderId: string | null): Promise<ExtractResult> {
   const region = await getRegion(regionId);
   if (!region) throw new MapRepositoryError(`Region ${regionId} not found.`);
   if (region.target.kind !== 'owned') throw new MapRepositoryError(`Region ${regionId} does not own a submap to extract.`);
   const childId = region.target.childMapId;
   const child = await getMap(childId);
   if (!child) throw new MapRepositoryError(`Child map ${childId} not found.`);
   const ancestorRoot = (await getMapAncestry(region.parentMapId))?.[0];

   await db.transaction('rw', [db.maps, db.mapRegions], async () => {
      await reparentRoot(childId, null);
      await updateRootLegend(childId, ancestorRoot?.legend ?? []);
      if (ancestorRoot?.viewLocked !== undefined) await setMapViewLocked(childId, ancestorRoot.viewLocked);
      await setRegionTarget(regionId, { kind: 'link', mapId: childId });
   });

   // Mint AFTER the flip, so a mint failure never leaves a MAP item pointing at a still-parented node.
   const item = await mintMapDrawerItem({ rootMapId: childId, name: child.name, parentFolderId });
   reloadDrawerIfOpen();

   const undo = async () => {
      // Restore the pre-extract rows verbatim (id-stable), then drop the minted drawer item WITHOUT reaping the
      // subtree (the generic item delete would strand it; the reference-aware delete would reap the child).
      await db.transaction('rw', [db.maps, db.mapRegions], async () => {
         await putMapNode(child);
         await putRegionRow(region);
      });
      if (await getItem(item.id)) await deleteItem(item.id);
      reloadDrawerIfOpen();
   };

   return { newRootId: childId, undo };
}

/**
 * Points region `regionId` at the standalone root `targetMapId` as a live link. Guards, in order: the target must
 * resolve to a root map; linking it must not loop the descent graph (see {@link wouldLinkCycle}). A region always
 * currently has a target: a current link (or broken link) is a cheap non-destructive swap; a current OWNED child
 * is orphaned by the re-link (no drawer item, no owner), so it is reaped - silently when empty, and only with
 * `confirmReap` when it holds content (a retained snapshot backs the undo). Many regions may link one root
 * (no back-pointer, no uniqueness). Throws {@link MapLinkCycleError} / {@link MapLinkReapNotConfirmedError} on the
 * guarded cases.
 */
export async function linkMapToRegion(regionId: string, targetMapId: string, opts?: LinkOptions): Promise<LinkResult> {
   const region = await getRegion(regionId);
   if (!region) throw new MapRepositoryError(`Region ${regionId} not found.`);
   const target = await getMap(targetMapId);
   if (!target) throw new MapRepositoryError(`Link target ${targetMapId} not found.`);
   if (target.parentMapId !== null) throw new MapRepositoryError(`Link target ${targetMapId} is not a standalone root.`);

   const hostRootId = (await getMapAncestry(region.parentMapId))?.[0]?.id ?? region.parentMapId;
   if (await wouldLinkCycle(hostRootId, targetMapId)) {
      throw new MapLinkCycleError(`Linking ${targetMapId} into ${hostRootId} would loop the map graph.`);
   }

   const priorTarget = region.target;

   // Current link or broken link: nothing to reap, a plain pointer swap.
   if (priorTarget.kind !== 'owned') {
      await setRegionTarget(regionId, { kind: 'link', mapId: targetMapId });
      return { reapedNonEmpty: false, undo: async () => { await setRegionTarget(regionId, priorTarget); } };
   }

   // Current owned child: it becomes unreachable after the re-link, so it must go.
   const childId = priorTarget.childMapId;
   const empty = await isMapSubtreeEmpty(childId);
   if (!empty && !opts?.confirmReap) {
      throw new MapLinkReapNotConfirmedError(`Region ${regionId} owns a non-empty submap; pass confirmReap to reap it.`);
   }
   // Capture the region + its whole child subtree + tag joins BEFORE reaping, so undo revives it verbatim.
   const snapshot = await snapshotRegionSubtree(regionId);
   await deleteMapSubtree(childId);
   await setRegionTarget(regionId, { kind: 'link', mapId: targetMapId });

   return {
      reapedNonEmpty: !empty,
      undo: async () => { if (snapshot) await restoreRegionSubtree(snapshot); },
   };
}

/**
 * Whether linking over region `regionId` would reap real content: true only when it currently owns a NON-EMPTY
 * child. 3b calls this to decide whether the destructive-reap confirm is needed before {@link linkMapToRegion}.
 */
export async function willLinkReapOwnedContent(regionId: string): Promise<boolean> {
   const region = await getRegion(regionId);
   if (!region || region.target.kind !== 'owned') return false;
   return !(await isMapSubtreeEmpty(region.target.childMapId));
}
