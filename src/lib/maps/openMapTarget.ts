// -- Repository / Store Imports --
import { getMapAncestry } from '@/lib/maps/mapRepository';
import { useMapStore } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { OpenEntityDeps } from '@/lib/portals/openEntityTab';

/*
 * The map deep-link open: resolves a `cotm://map/<nodeId>[#pinId]` to its tree, opens (or focuses) the ROOT
 * map's tab, then navigates the tab down to the node and reveals the POI. Composes the map repository (ancestry
 * walk) + the tab manager (open-or-focus) + the singleton map store (the non-fly-in jump). Lives here, not in
 * `openEntityTab`, so the map-specific resolve stays in the map area. A missing node calls `onMissing` and
 * no-ops; a missing pin opens the node and skips the reveal (mirrors a dead pdf page).
 */
export async function openMapTarget(nodeId: string, pin: string | undefined, deps: OpenEntityDeps): Promise<void> {
   const ancestry = await getMapAncestry(nodeId);
   if (!ancestry || ancestry.length === 0) return deps.onMissing();

   // The map TAB is keyed by the tree's ROOT; open-or-focus it, then descend to the node within the tab.
   const rootId = ancestry[0].id;
   await deps.actions.openMapTab(rootId);

   // A structural ancestry never crosses a link, so every hop shares the one lineage root.
   const trail = ancestry.map((node) => ({ id: node.id, name: node.name, lineageRootId: rootId }));
   await useMapStore.getState().actions.revealNode(trail, pin);
   deps.onNavigated?.();
}
