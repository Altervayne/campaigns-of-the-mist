// -- Repository Imports --
import { getPin } from '@/lib/maps/mapPinRepository';
import { getMap } from '@/lib/maps/mapRepository';

// -- Type Imports --
import type { LinkMetadata } from '@/lib/portals/linkMetadata';

/**
 * Reads a map link's metadata from the map repositories (maps are NOT drawer aggregates). The `id` is a tree
 * NODE; a missing node is a confirmed miss. When a POI is addressed, the label reads `node — pin` (a resolvable
 * pin), else the node name alone; an unresolvable pin degrades to the node name, never a miss (the node exists).
 */
export async function loadMapLinkMetadata(nodeId: string, pinId?: string): Promise<LinkMetadata> {
   const node = await getMap(nodeId);
   if (!node) return { exists: false };
   if (!pinId) return { exists: true, displayName: node.name };
   const pin = await getPin(pinId);
   const pinName = pin && pin.kind === 'poi' ? pin.name : undefined;
   return { exists: true, displayName: pinName ? `${node.name} — ${pinName}` : node.name };
}
