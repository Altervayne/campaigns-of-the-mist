// -- Library Imports --
import cuid from 'cuid';

// -- Local Imports --
import { rewriteMapBody, rewriteMapHref } from './mapPortalRewrite';

// -- Type Imports --
import type { FullMap, MapPin } from '@/lib/types/map';

/*
 * Tree-aware re-identification of a map tree, for importing/cloning it as a fresh, independent copy. The generic
 * `deepReId` is WRONG here (as it is for a board): it remints every `id` independently, so `parentMapId`, an
 * owned target's `childMapId`, and a pin's `mapId` cross-references would no longer resolve. This builds ONE
 * old->new id map over NODE ids and rewrites every reference through it, keeping the region<->child 1:1 and
 * exactly-one-root invariants. A LINK target's `mapId` points at an external root outside the envelope, so it
 * is left unmapped - it dangles on import like an external `cotm://` portal, repaired by broken-link repair.
 *
 * Regions and pins get fresh ids too, but they are not indexed by anything within the tree (a region/POI id is
 * only a `mapLocation` entityId, and those joins do not travel), so they need no id map. Legend keys and a quick
 * pin's `legendKey` are scoped to one tree's root legend with no cross-tree lookup, so they are left unchanged.
 * Within-tree `cotm://map/<id>` portal targets (a POI `target`, a region/POI `body` link) follow their node to
 * its new id; external targets are left for broken-portal repair.
 */

export interface ReIdMapTreeOptions {
   /** Force the new ROOT id to this value (update-in-place keeps the existing root id so its links survive). Omit for a fresh cuid. */
   forcedRootId?: string;
}

/** Returns a new tree with fresh ids throughout, references remapped, and within-tree portals rewritten. */
export function reIdMapTree(tree: FullMap, opts: ReIdMapTreeOptions = {}): FullMap {
   const idMap = new Map<string, string>();
   for (const node of tree.maps) {
      const isRoot = node.parentMapId === null;
      idMap.set(node.id, isRoot && opts.forcedRootId ? opts.forcedRootId : cuid());
   }

   const maps = tree.maps.map((node) => ({
      ...node,
      id: idMap.get(node.id)!,
      parentMapId: node.parentMapId === null ? null : idMap.get(node.parentMapId) ?? node.parentMapId,
   }));

   const regions = tree.regions.map((region) => ({
      ...region,
      id: cuid(),
      parentMapId: idMap.get(region.parentMapId) ?? region.parentMapId,
      // Owned children ride the id map (they are nodes in this envelope); a link's external root is left as-is.
      target: region.target.kind === 'owned'
         ? { kind: 'owned' as const, childMapId: idMap.get(region.target.childMapId) ?? region.target.childMapId }
         : region.target,
      ...(region.body !== undefined ? { body: rewriteMapBody(region.body, idMap) } : {}),
   }));

   const pins = tree.pins.map((pin): MapPin => {
      if (pin.kind === 'poi') {
         return {
            ...pin,
            id: cuid(),
            mapId: idMap.get(pin.mapId) ?? pin.mapId,
            ...(pin.target !== undefined ? { target: rewriteMapHref(pin.target, idMap) } : {}),
            ...(pin.body !== undefined ? { body: rewriteMapBody(pin.body, idMap) } : {}),
         };
      }
      return { ...pin, id: cuid(), mapId: idMap.get(pin.mapId) ?? pin.mapId };
   });

   return { rootId: idMap.get(tree.rootId) ?? tree.rootId, name: tree.name, maps, regions, pins };
}
