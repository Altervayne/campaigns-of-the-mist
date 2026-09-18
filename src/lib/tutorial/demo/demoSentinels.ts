/*
 * Reserved ids for the tutorial engine's isolated demo content. A demo entity lives only in
 * memory and is discarded on tutorial exit, so its ids are fixed sentinels that can never
 * collide with a generated `cuid`. The shared prefix lets every registry lister and future
 * per-instance consumer skip demo ids with one predicate. This module is a pure leaf (no
 * store, no asset import) so the character registry can filter on it without a cycle.
 */

/** Common prefix on every reserved demo id; the branch key for skip-guards. */
export const DEMO_ID_PREFIX = '__tutorial_demo';

/** The demo character's id, doubling as its registry key (character id === registry key). */
export const DEMO_CHARACTER_ID = '__tutorial_demo_character__';

/** The demo board's id, doubling as its registry key AND the sentinel the in-memory repository backend claims. */
export const DEMO_BOARD_ID = '__tutorial_demo_board__';

/** The demo note's id, doubling as its registry key AND the sentinel the in-memory note backend claims. */
export const DEMO_NOTE_ID = '__tutorial_demo_note__';

/** The portal-graph entry board (The Sunken Vault): its registry key + the sentinel the board backend claims. */
export const DEMO_PORTAL_BOARD_ID = '__tutorial_demo_portal_board__';

/** The portal-graph note (Field Notes): its registry key + the sentinel the note backend claims. */
export const DEMO_PORTAL_NOTE_ID = '__tutorial_demo_portal_note__';

/** The portal-graph leaf board (The Deeper Vault): its registry key + the sentinel the board backend claims. */
export const DEMO_PORTAL_BOARD2_ID = '__tutorial_demo_portal_board2__';

// The demo DRAWER's folder + item ids. Unlike every other demo, routing is NOT by these ids (real drawer
// ids are cuids) - it is by the demo-drawer backend's module flag. The ids carry the shared prefix purely
// for legibility in a fixture dump.

/** Demo drawer folder "The Vault Crew". */
export const DEMO_DRAWER_FOLDER_CREW_ID = '__tutorial_demo_drawer_folder_crew__';

/** Demo drawer folder "Handouts". */
export const DEMO_DRAWER_FOLDER_HANDOUTS_ID = '__tutorial_demo_drawer_folder_handouts__';

/** Demo drawer item holding the demo board (FULL_BOARD). */
export const DEMO_DRAWER_ITEM_BOARD_ID = '__tutorial_demo_drawer_item_board__';

/** Demo drawer item holding a status tracker. */
export const DEMO_DRAWER_ITEM_TRACKER_ID = '__tutorial_demo_drawer_item_tracker__';

/** Demo drawer item holding the demo character (FULL_CHARACTER_SHEET). */
export const DEMO_DRAWER_ITEM_CHARACTER_ID = '__tutorial_demo_drawer_item_character__';

/** Demo drawer item holding the demo note (NOTE). */
export const DEMO_DRAWER_ITEM_NOTE_ID = '__tutorial_demo_drawer_item_note__';

/**
 * The demo portrait's stand-in asset id. NOT a content hash and never stored: the portrait
 * seam in `useAssetObjectUrl` short-circuits it to a bundled placeholder before any asset-store
 * read, so the demo shows a picture with zero Dexie access.
 */
export const DEMO_PORTRAIT_ASSET_ID = '__tutorial_demo_portrait__';

// The demo MAP tree ids. Nodes are classified by the sentinel PREFIX (a write for a demo node id can
// never fall through to Dexie); regions/pins are cuid-keyed at runtime, so the map backend classifies
// them by a reverse index instead. The fixture's own region/pin ids carry the prefix purely for
// legibility in a dump and to keep them stable for the tutorial definition to reference.

/** The demo map tree's ROOT node id, doubling as its map-tab id AND the sentinel the map backend claims. */
export const DEMO_MAP_ID = '__tutorial_demo_map__';

/** The demo map's pre-built child (sub)map node id (a descent lands here); prefixed so its writes route to memory. */
export const DEMO_MAP_CHILD_ID = '__tutorial_demo_map_child__';

/** The pre-drawn region on the root that opens the child submap. */
export const DEMO_MAP_REGION_ID = '__tutorial_demo_map_region__';

/** The pre-placed POI on the root node. */
export const DEMO_MAP_POI_ID = '__tutorial_demo_map_poi__';

/** The pre-placed POI on the child node, so a descent lands on real content. */
export const DEMO_MAP_CHILD_POI_ID = '__tutorial_demo_map_child_poi__';

/** The pre-authored quick-pin legend type on the root's shared legend. */
export const DEMO_MAP_LEGEND_KEY = '__tutorial_demo_map_legend__';

/**
 * The demo map's base-image stand-in hash. NOT a content hash and never stored: the base-texture read
 * seam (`getMapBlob`) short-circuits it to a bundled image before any `mapAssets` read, mirroring the
 * portrait seam, so the demo map renders with zero Dexie access. Prefixed so `isDemoId` claims it.
 */
export const DEMO_MAP_IMAGE_HASH = '__tutorial_demo_map_image__';

/** True for any reserved demo id (character, portrait, and future board/portal-graph ids). */
export function isDemoId(id: string): boolean {
   return id.startsWith(DEMO_ID_PREFIX);
}
