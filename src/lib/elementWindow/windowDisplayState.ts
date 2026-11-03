// -- Type Imports --
import type { CardViewMode } from '@/lib/types/character';
import type { GeneralItemType } from '@/lib/types/drawer';

/*
 * How a window shows a saved drawer item is the window's own business: a card's side, view mode and expanded
 * sheet, a roll table's layout and roll results. None of it is ever written back to the drawer row. A commit
 * takes these fields from the stored row (strip); a reseed takes them from the window (overlay), so the embed
 * sync's echo guard still recognizes its own committed value.
 */

/** Drawer item types whose content is a `Card`. */
export const CARD_ITEM_TYPES: ReadonlySet<GeneralItemType> = new Set<GeneralItemType>([
   'CHARACTER_CARD',
   'CHARACTER_THEME',
   'GROUP_THEME',
   'LOADOUT_THEME',
   'IMAGE_CARD',
   'CHALLENGE_CARD',
]);

const CARD_DISPLAY_KEYS = ['isFlipped', 'viewMode', 'expanded'] as const;
const ROLL_TABLE_DISPLAY_KEYS = ['display', 'lastRoll', 'history'] as const;

/** A card's window-local display state. */
export interface WindowCardDisplay {
   isFlipped: boolean;
   viewMode: CardViewMode | null;
   expanded: boolean;
}

function displayKeysFor(type: GeneralItemType): readonly string[] {
   if (CARD_ITEM_TYPES.has(type)) return CARD_DISPLAY_KEYS;
   if (type === 'ROLL_TABLE') return ROLL_TABLE_DISPLAY_KEYS;
   return [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
   return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * `target` with every display key taken from `source`. A key `source` leaves unset is removed, so the result
 * serializes exactly like a value that never had it. Key order of `target` is kept.
 */
function withDisplayFrom<T>(keys: readonly string[], target: T, source: unknown): T {
   if (keys.length === 0 || !isRecord(target)) return target;
   const from = isRecord(source) ? source : {};
   const out: Record<string, unknown> = { ...target };
   for (const key of keys) {
      if (from[key] === undefined) delete out[key];
      else out[key] = from[key];
   }
   return out as T;
}

/** The value to commit: `next` with its display fields reset to the stored row's. */
export function stripWindowDisplayState<T>(type: GeneralItemType, next: T, stored: unknown): T {
   return withDisplayFrom(displayKeysFor(type), next, stored);
}

/** The value to show or reseed: the stored row with the window's own display fields on top. */
export function overlayWindowDisplayState<T>(type: GeneralItemType, stored: T, local: unknown): T {
   return withDisplayFrom(displayKeysFor(type), stored, local);
}

/** Reads a card's display state; anything that is not a card reads as the face-up default. */
export function readWindowCardDisplay(content: unknown): WindowCardDisplay {
   const card = isRecord(content) ? content : {};
   return {
      isFlipped: card.isFlipped === true,
      viewMode: card.viewMode === 'SIDE_BY_SIDE' || card.viewMode === 'FLIP' ? card.viewMode : null,
      expanded: card.expanded === true,
   };
}
