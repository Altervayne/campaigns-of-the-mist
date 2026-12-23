// -- Utils Imports --
import { EMBEDDED_CARD_SIZE, EMBEDDED_TRACKER_SIZES, EXPANDED_CARD_SIZE } from '@/lib/board/embedDrawerItem';
import { LEGACY_IMAGE_CARD_SIZE, clampCardHeight, clampCardWidth } from '@/lib/constants/imageCard';
import { drawerEmbedSlot } from './drawerEmbedKind';
import { isLiveJournal, liveElementItemType } from './liveElement';
import { readWindowCardDisplay } from './windowDisplayState';

// -- Type Imports --
import type { ElementAddress } from './elementAddress';
import type { LiveElement } from './liveElement';
import type { WindowCardDisplay } from './windowDisplayState';
import type { Card, ImageCardDetails } from '@/lib/types/character';
import type { DrawerItemContent, GeneralItemType } from '@/lib/types/drawer';

export interface WindowSize {
   width: number;
   height: number;
}

/*
 * Element windows are sized from their content, never the other way round: the element renders at its own
 * board footprint and the window wraps it. The row heights below mirror the frame's classes (title bar `h-8`,
 * owner row `h-[23px]`, the banner and footer paddings, the mat's `px-[11px] py-2`); every row carries its own
 * border inside that height.
 */
const WINDOW_BORDER = 1;
const TITLE_ROW = 32;
const OWNER_ROW = 23;
const BANNER_ROW = 27;
const FOOTER_ROW = 45;
const MAT_PAD_X = 11;
const MAT_PAD_Y = 8;
const VIEWPORT_MARGIN = 16;

/** The faces of a side-by-side card sit in a `gap-1` row. */
const SIDE_BY_SIDE_GAP = 4;

/** A card's window width; narrower elements keep it so every window lines up. */
const MIN_WINDOW_WIDTH = EMBEDDED_CARD_SIZE.width + 2 * MAT_PAD_X + 2 * WINDOW_BORDER;

const DEFAULT_TRACKER_SIZE = EMBEDDED_TRACKER_SIZES.STATUS;

/** Which optional rows the window shows around its body. */
export interface ElementWindowRows {
   banner: boolean;
   footer: boolean;
}

/** The window size that fits `content` and the given rows, clamped to the viewport (the body then scrolls). */
export function elementWindowSize(content: WindowSize, rows: ElementWindowRows, viewport: WindowSize): WindowSize {
   const width = Math.max(MIN_WINDOW_WIDTH, content.width + 2 * MAT_PAD_X + 2 * WINDOW_BORDER);
   const height = 2 * WINDOW_BORDER + TITLE_ROW + OWNER_ROW
      + (rows.banner ? BANNER_ROW : 0)
      + (rows.footer ? FOOTER_ROW : 0)
      + content.height + 2 * MAT_PAD_Y;
   return {
      width: Math.min(width, viewport.width - 2 * VIEWPORT_MARGIN),
      height: Math.min(height, viewport.height - 2 * VIEWPORT_MARGIN),
   };
}

/** The size a window opens at, before its content is known: a card's, the most common element. */
export function elementWindowOpeningSize(address: ElementAddress, viewport: WindowSize): WindowSize {
   return elementWindowSize(EMBEDDED_CARD_SIZE, { banner: false, footer: address.kind === 'drawerItem' }, viewport);
}

/** A journal window shows the journal at the sheet journal's footprint, which is a card's. */
export const DRAWER_JOURNAL_FOOTPRINT: WindowSize = EMBEDDED_CARD_SIZE;

/** First-open size of a roll table window; the user resizes it from there and the size is remembered. */
export const ROLL_TABLE_WINDOW_SIZE: WindowSize = { width: 360, height: 480 };
/** The remembered-size key shared by every roll table window. */
export const ROLL_TABLE_WINDOW_PERSIST_KEY = 'element-roll-table';

/** The geometry of a drawer item window. */
export interface DrawerItemWindowGeometry {
   /** The element's footprint, which the window wraps; null for a resizable document. */
   footprint: WindowSize | null;
   /** The window's fixed size, or its first-open size when resizable. */
   size: WindowSize;
   /** Remembered-size key; set only for a resizable window. */
   persistKey?: string;
}

/**
 * Sizes a drawer item window. Cards, trackers and journals get a fixed window around their footprint; a roll
 * table gets a resizable one. Before the row is read (`type` null) the window takes the opening size.
 */
export function drawerItemWindowGeometry(
   type: GeneralItemType | null,
   content: DrawerItemContent | undefined,
   display: WindowCardDisplay,
   rows: ElementWindowRows,
   viewport: WindowSize,
): DrawerItemWindowGeometry {
   if (type === 'ROLL_TABLE') {
      return { footprint: null, size: ROLL_TABLE_WINDOW_SIZE, persistKey: ROLL_TABLE_WINDOW_PERSIST_KEY };
   }
   const footprint = type === 'JOURNAL'
      ? DRAWER_JOURNAL_FOOTPRINT
      : type && content && drawerEmbedSlot(type) ? drawerEmbedFootprint(type, content, display) : null;
   // Nothing to wrap yet: the card-sized window every drawer window opens at.
   if (!footprint) return { footprint: null, size: elementWindowSize(EMBEDDED_CARD_SIZE, rows, viewport) };
   return { footprint, size: elementWindowSize(footprint, rows, viewport) };
}

/** The footprint of a live sheet element: a card at its own display state, a tracker, or a journal. */
export function liveElementFootprint(element: LiveElement): WindowSize {
   if (isLiveJournal(element)) return DRAWER_JOURNAL_FOOTPRINT;
   return drawerEmbedFootprint(liveElementItemType(element), element, readWindowCardDisplay(element));
}

/** The rendered footprint of a drawer card or tracker, given the window's display state for a card. */
export function drawerEmbedFootprint(type: GeneralItemType, content: DrawerItemContent, display: WindowCardDisplay): WindowSize {
   if (type === 'IMAGE_CARD') {
      const details = (content as Card).details as ImageCardDetails | null;
      return {
         width: clampCardWidth(details?.width || LEGACY_IMAGE_CARD_SIZE.width),
         height: clampCardHeight(details?.height || LEGACY_IMAGE_CARD_SIZE.height),
      };
   }
   if ('trackerType' in content) return EMBEDDED_TRACKER_SIZES[content.trackerType] ?? DEFAULT_TRACKER_SIZE;
   if (type === 'CHALLENGE_CARD' && display.expanded) return EXPANDED_CARD_SIZE;
   if (display.viewMode === 'SIDE_BY_SIDE') {
      return { width: 2 * EMBEDDED_CARD_SIZE.width + SIDE_BY_SIDE_GAP, height: EMBEDDED_CARD_SIZE.height };
   }
   return EMBEDDED_CARD_SIZE;
}
