// -- Local Imports --
import { DEMO_MAP_IMAGE_DIMS } from './demoMapImage';
import {
   DEMO_MAP_CHILD_ID,
   DEMO_MAP_CHILD_POI_ID,
   DEMO_MAP_ID,
   DEMO_MAP_IMAGE_HASH,
   DEMO_MAP_LEGEND_KEY,
   DEMO_MAP_POI_ID,
   DEMO_MAP_REGION_ID,
} from './demoSentinels';

// -- Type Imports --
import type { DemoMapFixture } from './demoMapBackend';
import type { MapNode, MapPath, MapPoi, MapRegion, QuickPinType } from '@/lib/types/map';

/*
 * The demo map tree the Maps tutorial teaches against: a root node over the bundled placeholder image,
 * pre-seeded with exactly what the tour leans on - a quick-pin legend type, one placed POI, one drawn
 * path, and one region that opens into a pre-built child submap (its own image + a POI, so a descent
 * lands on real content). Every node points at the bundled image hash (short-circuited in the base-
 * texture read), and nothing references a real asset/tag/drawer row, so the whole tree lives in memory.
 * The assembled template is deep-frozen and a fresh `structuredClone` is handed out per run, so a demo
 * gesture mutates only the clone and the next run starts clean.
 */

const ROOT_NAME = 'The Drowned Coast';
const CHILD_NAME = 'The Tide Vault';

/** Fixed timestamps so the fixture is deterministic (real rows get `Date.now()`; these never race one). */
const T = 1_700_000_000_000;

function buildDemoMap(): DemoMapFixture {
   const root: MapNode = {
      id: DEMO_MAP_ID,
      parentMapId: null,
      name: ROOT_NAME,
      imageAssetHash: DEMO_MAP_IMAGE_HASH,
      dims: { ...DEMO_MAP_IMAGE_DIMS },
      tileset: null,
      legend: [{ key: DEMO_MAP_LEGEND_KEY, shape: 'teardrop', color: '#c94f4f', label: 'Hazard' } satisfies QuickPinType],
      viewport: null,
      paths: [buildDemoPath()],
      order: T,
      createdAt: T,
      updatedAt: T,
   };

   const child: MapNode = {
      id: DEMO_MAP_CHILD_ID,
      parentMapId: DEMO_MAP_ID,
      name: CHILD_NAME,
      imageAssetHash: DEMO_MAP_IMAGE_HASH,
      dims: { ...DEMO_MAP_IMAGE_DIMS },
      tileset: null,
      viewport: null,
      order: T,
      createdAt: T,
      updatedAt: T,
   };

   // A box-drawn rect over the coast: center-origin, size carried by scaleX/scaleY (the frozen convention).
   const region: MapRegion = {
      id: DEMO_MAP_REGION_ID,
      parentMapId: DEMO_MAP_ID,
      target: { kind: 'owned', childMapId: DEMO_MAP_CHILD_ID },
      shape: { kind: 'rect' },
      transform: { x: 900, y: 560, scaleX: 260, scaleY: 200, rotation: 0 },
      label: CHILD_NAME,
      color: '#4f8fc9',
      createdAt: T,
      updatedAt: T,
   };

   const rootPoi: MapPoi = { id: DEMO_MAP_POI_ID, mapId: DEMO_MAP_ID, kind: 'poi', x: 560, y: 560, name: 'Lantern Post', order: T, createdAt: T, updatedAt: T };
   const childPoi: MapPoi = { id: DEMO_MAP_CHILD_POI_ID, mapId: DEMO_MAP_CHILD_ID, kind: 'poi', x: 800, y: 500, name: "The Warden's Door", order: T, createdAt: T, updatedAt: T };

   return { maps: [root, child], regions: [region], pins: [rootPoi, childPoi] };
}

/** A short pre-drawn route across the root's coast (world-space level-0 coord pairs). */
function buildDemoPath(): MapPath {
   return { id: `${DEMO_MAP_REGION_ID}_path`, points: [340, 640, 560, 560, 780, 600, 1000, 520], smoothness: 0.5, lineStyle: 'solid', width: 4, color: '#e2c275' };
}

/** Recursively freezes an object graph so the shared template cannot be mutated in place. */
function deepFreeze<T>(value: T): T {
   if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value as Record<string, unknown>).forEach(deepFreeze);
      Object.freeze(value);
   }
   return value;
}

/** The frozen template, built once. Never handed out directly - clone it. */
const DEMO_MAP_TEMPLATE = deepFreeze(buildDemoMap());

/** A fresh, mutable demo map tree for one tutorial run (a deep clone of the frozen template). */
export function createDemoMap(): DemoMapFixture {
   return structuredClone(DEMO_MAP_TEMPLATE);
}

// Root-node baselines, derived from the fixture so a fixture change can never leave a gate pre-satisfied
// (a region/POI/path already present) or unreachable. The tutorial's create/place/draw gates count against
// these on the ROOT node.

/** Regions on the root node at seed time. */
export const DEMO_MAP_REGION_BASELINE = DEMO_MAP_TEMPLATE.regions.filter((region) => region.parentMapId === DEMO_MAP_ID).length;
/** POIs on the root node at seed time. */
export const DEMO_MAP_POI_BASELINE = DEMO_MAP_TEMPLATE.pins.filter((pin) => pin.mapId === DEMO_MAP_ID && pin.kind === 'poi').length;
/** Saved paths on the root node at seed time. */
export const DEMO_MAP_PATH_BASELINE = (DEMO_MAP_TEMPLATE.maps.find((node) => node.id === DEMO_MAP_ID)?.paths ?? []).length;
