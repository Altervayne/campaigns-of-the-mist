// -- Data Imports --
import { listRegions } from '@/lib/maps/mapRegionRepository';
import { listPins } from '@/lib/maps/mapPinRepository';

// -- Type Imports --
import type { MapPoi } from '@/lib/types/map';

/*
 * The link picker's map-drill data: the POIs and sub-areas of one node, so the picker can walk a tree and
 * target a specific node (`cotm://map/<nodeId>`) or a POI on it (`cotm://map/<nodeId>#<pinId>`) - the links
 * copy-link used to be the only way to produce. Pure persistence read, no store/DOM, so it unit-tests against
 * fake-indexeddb like the other map repositories.
 */

/** A POI reachable from a node, addressable as `cotm://map/<nodeId>#<id>`. */
export interface MapLinkPoi {
   id: string;
   name: string;
}

/** A sub-area of a node: its child node, to drill into further. */
export interface MapLinkArea {
   childMapId: string;
   label: string;
}

export interface MapLinkChildren {
   pois: MapLinkPoi[];
   areas: MapLinkArea[];
}

/** Loads a node's POIs (in placement order) and its sub-areas (in draw order), for the picker's map drill. */
export async function loadMapLinkChildren(nodeId: string): Promise<MapLinkChildren> {
   const [pins, regions] = await Promise.all([listPins(nodeId), listRegions(nodeId)]);
   return {
      pois: pins.filter((pin): pin is MapPoi => pin.kind === 'poi').map((pin) => ({ id: pin.id, name: pin.name })),
      areas: regions.map((region) => ({
         childMapId: region.target.kind === 'owned' ? region.target.childMapId : region.target.mapId,
         label: region.label,
      })),
   };
}
