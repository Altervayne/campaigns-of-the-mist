// -- Local Imports --
import { normalizeRegionTarget } from './mapRegionRepository';

// -- Type Imports --
import type { FullMap } from '@/lib/types/map';

/*
 * The FOREVER-import seam for a FULL_MAP envelope. Maps are 2.0-native, so import does NOT run the harmonizer;
 * this runs in its place (before re-id) as identity-plus-safety, and is where any future MapNode/region/pin
 * model change adds its forward step so old `.cotm` map files stay importable. It enforces the tree invariants
 * a file must satisfy and defensively resets derived state:
 *   - exactly one root (parentMapId null) - zero or many is corrupt, so it throws (the caller toasts a failure)
 *   - region target upgrade - a legacy `{ childMapId }` row becomes an owned target, so any `.cotm` exported
 *     before the union stays importable (the FOREVER-import contract)
 *   - region <-> child 1:1 - drop a region whose parent node is missing, or an OWNED region whose child node is
 *     not in the tree; a LINK region's `mapId` is an EXTERNAL root by design, so it is KEPT (possibly broken)
 *   - pin locality - drop a pin whose node is not in the tree
 *   - tileset status reset to `pending` - tiles are derived and never travel, so every oversized node re-tiles
 *     on first open (a stale `ready` from the origin machine would render blank here)
 * An orphan CHILD node (a valid parent, but no region opens it) is KEPT: unreachable but harmless, and dropping
 * it would silently lose authored content.
 */

/** Thrown when a FULL_MAP file has zero or several roots; the tree is ambiguous and the import is rejected. */
export class InvalidFullMapError extends Error {}

/** Validates + normalizes a parsed FULL_MAP tree, returning a fresh tree. Throws on a non-unique root. */
export function normalizeFullMap(tree: FullMap): FullMap {
   const roots = tree.maps.filter((node) => node.parentMapId === null);
   if (roots.length !== 1) {
      throw new InvalidFullMapError(`FULL_MAP must have exactly one root, found ${roots.length}.`);
   }

   const nodeIds = new Set(tree.maps.map((node) => node.id));

   // Reset every oversized node's tile status; tiles regenerate from the restored source on first open.
   const maps = tree.maps.map((node) =>
      node.tileset ? { ...node, tileset: { ...node.tileset, status: 'pending' as const } } : node,
   );

   const regions = tree.regions.map(normalizeRegionTarget).filter((region) => {
      if (!nodeIds.has(region.parentMapId)) {
         console.warn(`Import: dropping region ${region.id} whose host node is outside the tree.`);
         return false;
      }
      // An owned child must be in the tree; a link's root is external by design and is kept.
      if (region.target.kind === 'owned' && !nodeIds.has(region.target.childMapId)) {
         console.warn(`Import: dropping owned region ${region.id} whose child is outside the tree.`);
         return false;
      }
      return true;
   });

   const pins = tree.pins.filter((pin) => {
      const kept = nodeIds.has(pin.mapId);
      if (!kept) console.warn(`Import: dropping pin ${pin.id} whose node is outside the tree.`);
      return kept;
   });

   return { rootId: roots[0].id, name: tree.name, maps, regions, pins };
}
