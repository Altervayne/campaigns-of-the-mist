// -- Type Imports --
import type { MapNode } from '@/lib/types/map';

/*
 * Pure reducers for descending and ascending the map tree within one map tab. The state is the ancestor
 * TRAIL (root -> current) plus the id of the currently displayed node; the store owns the async loads and
 * these just move the marker. Kept separate so the traversal logic is unit-testable free of Dexie/React.
 */

/** One crumb: a node id plus its display name (for the breadcrumb). */
export interface TrailNode {
   id: string;
   name: string;
}

/** The navigation marker for a map tab: where you are and how you got there. */
export interface MapNavState {
   /** Root -> current ancestor path; the last entry is the displayed node. */
   trail: TrailNode[];
   /** The displayed node id, or `null` before a root is set. Always equals the last trail id when set. */
   currentNodeId: string | null;
}

/** The empty marker (no map active). */
export const EMPTY_NAV: MapNavState = { trail: [], currentNodeId: null };

/** Starts a trail at the root node. */
export function rootNav(node: MapNode): MapNavState {
   return { trail: [{ id: node.id, name: node.name }], currentNodeId: node.id };
}

/** Descends into a child, appending it to the trail. */
export function descend(nav: MapNavState, child: TrailNode): MapNavState {
   return { trail: [...nav.trail, child], currentNodeId: child.id };
}

/** Ascends to the trail entry at `index`, dropping everything below it. A no-op for an out-of-range index. */
export function ascendTo(nav: MapNavState, index: number): MapNavState {
   if (index < 0 || index >= nav.trail.length) return nav;
   const trail = nav.trail.slice(0, index + 1);
   return { trail, currentNodeId: trail[trail.length - 1].id };
}

/** Patches the display name of the trail entry for `nodeId` (used once a descended child's name loads). */
export function renameTrailNode(nav: MapNavState, nodeId: string, name: string): MapNavState {
   if (!nav.trail.some((node) => node.id === nodeId)) return nav;
   return { ...nav, trail: nav.trail.map((node) => (node.id === nodeId ? { ...node, name } : node)) };
}

/** The parent trail index of the current node, or `null` at the root. */
export function parentIndex(nav: MapNavState): number | null {
   return nav.trail.length >= 2 ? nav.trail.length - 2 : null;
}
