// -- Utils Imports --
import { EMBEDDED_CARD_SIZE, EMBEDDED_TRACKER_SIZES, EXPANDED_CARD_SIZE } from '@/lib/board/embedDrawerItem';
import { LEGACY_IMAGE_CARD_SIZE, clampCardHeight, clampCardWidth } from '@/lib/constants/imageCard';

// -- Type Imports --
import type { ElementAddress } from './elementAddress';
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

/** The rendered footprint of a drawer card or tracker, given the window's display state for a card. */
export function drawerEmbedFootprint(type: GeneralItemType, content: DrawerItemContent, display: WindowCardDisplay): WindowSize {
   if (type === 'IMAGE_CARD') {
      const details = (content as Card).details as ImageCardDetails;
      return {
         width: clampCardWidth(details.width || LEGACY_IMAGE_CARD_SIZE.width),
         height: clampCardHeight(details.height || LEGACY_IMAGE_CARD_SIZE.height),
      };
   }
   if ('trackerType' in content) return EMBEDDED_TRACKER_SIZES[content.trackerType] ?? DEFAULT_TRACKER_SIZE;
   if (type === 'CHALLENGE_CARD' && display.expanded) return EXPANDED_CARD_SIZE;
   if (display.viewMode === 'SIDE_BY_SIDE') {
      return { width: 2 * EMBEDDED_CARD_SIZE.width + SIDE_BY_SIDE_GAP, height: EMBEDDED_CARD_SIZE.height };
   }
   return EMBEDDED_CARD_SIZE;
}
