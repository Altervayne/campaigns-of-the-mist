/*
 * The tagging substrate's stored shapes. Both are Level-0 CRDT shapes: flat,
 * id-keyed, all fields primitive/plain (so `structuredClone`-safe), and every write
 * is commutative - a tag definition merges by id, an assignment is an idempotent
 * member of a set keyed by `(entityType, entityId, tagId)`. Nothing here nests or
 * embeds another record.
 */

/**
 * How a tag renders on an element: an icon-only chip (name in a tooltip), a pill with both
 * the icon and the label, or a label-only pill.
 */
export type TagDisplayMode = 'icon' | 'full' | 'label';

/** The default a tag renders as, and the backfill for a stored row that predates the field. */
export const DEFAULT_TAG_DISPLAY: TagDisplayMode = 'full';

const TAG_DISPLAY_MODES: readonly TagDisplayMode[] = ['icon', 'full', 'label'];

/** Fills a missing or invalid `display` on a stored row so a pre-`display` tag renders as a full pill, never broken. */
export function normalizeTagRecord(row: TagRecord): TagRecord {
   return TAG_DISPLAY_MODES.includes(row.display) ? row : { ...row, display: DEFAULT_TAG_DISPLAY };
}

/** Identity used to dedupe and re-link a tag: its name, trimmed and lowercased. */
export function normalizeTagIdentity(name: string): string {
   return name.trim().toLowerCase();
}

/**
 * A tag definition in the `tags` store (Dexie `version(9)`) - a managed library entry
 * like a theme or card palette. The tag's identity and appearance only; membership
 * lives entirely in `tagAssignments`, so a tag row never lists what it is applied to.
 */
export interface TagRecord {
   /** Stable unique identifier (primary key): a minted `cuid()`. */
   id: string;
   /** User-facing name. */
   name: string;
   /** Lucide icon id shown when the tag has no image. */
   icon: string;
   /** Owned image asset hash in the `assets` store, or `null` for an icon-only tag. */
   imageAssetHash: string | null;
   /** Free-text "when to use" note. */
   description: string;
   /** Optional accent color (any CSS color string), or `null` to inherit. */
   color: string | null;
   /** How the tag renders on an element. */
   display: TagDisplayMode;
   /** Fractional sort key; ordered lexicographically, generated between neighbors so a reorder rewrites no siblings. */
   order: string;
   /** Epoch ms the tag was soft-deleted, or `null` while active (assignments survive a soft-delete). */
   deletedAt: number | null;
   /** Epoch ms the tag was created. */
   createdAt: number;
   /** Epoch ms of the last edit (including soft-delete / restore). */
   updatedAt: number;
}

/**
 * The kind of thing a tag can be applied to. A string union, extensible with zero
 * schema change: a new kind is added here and works against the same join store and
 * indexes. `boardElement` keys on a board item's id.
 */
export type TaggableEntityType = 'drawerItem' | 'mapLocation' | 'boardElement';

/**
 * One membership row in the `tagAssignments` store (Dexie `version(9)`): tag `tagId`
 * is applied to entity `(entityType, entityId)`. The generic join keeps tags off the
 * entity's own row (out of a linked character's `content` blob, off each surface's
 * undo/version). A unique compound index enforces at most one row per triple.
 */
export interface TagAssignmentRecord {
   /** Stable unique identifier (primary key): a minted `cuid()`. */
   id: string;
   /** The applied tag's id. */
   tagId: string;
   /** The tagged entity's kind. */
   entityType: TaggableEntityType;
   /** The tagged entity's id, within its kind. */
   entityId: string;
   /** Epoch ms the tag was applied. */
   createdAt: number;
}
