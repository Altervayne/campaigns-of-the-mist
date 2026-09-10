// -- React Imports --
import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { X } from 'lucide-react';

// -- Package Imports --
import { PopAWindow } from 'react-pop-a-window';
import 'react-pop-a-window/styles.css';

// -- Basic UI Imports --
import { Scroller } from '@/components/ui/Scroller';

// -- Store Imports --
import { useAppSettingsStore } from '@/lib/stores/appSettingsStore';

/** Panel width for the card-creation window; mirrors the `w-96` footprint so the drag clamp knows it. */
export const CARD_WINDOW_WIDTH = 384;
/** Panel width for the portal-picker window; mirrors the picker's `w-[28rem]` footprint. */
export const PORTAL_WINDOW_WIDTH = 448;
/** Panel width for the portal restyle editor window. */
export const PORTAL_EDITOR_WIDTH = 340;
/** Screen-px margin a floating window keeps from the board edges (drag / resize clamp seed). */
export const BOARD_WINDOW_MARGIN = 16;

/** First-open height when nothing is remembered for this window kind; the user resizes from here. */
const DEFAULT_WINDOW_HEIGHT = 460;
/** Resize bounds. Width floor covers the narrowest consumer; ceilings are further capped by the viewport. */
const WINDOW_MIN_WIDTH = 280;
const WINDOW_MAX_WIDTH = 760;
const WINDOW_MIN_HEIGHT = 200;
const WINDOW_MAX_HEIGHT = 900;

/*
 * Thin adapter over `react-pop-a-window` - the app's own package for non-modal, draggable, resizable floating
 * windows. The package themes through `--paw-*` custom properties; those are bound to the app's theme tokens so
 * the shell stays palette-adaptive across game / custom themes and light-dark (the tokens already flip under
 * `.dark`, so no `paw-dark` class is needed). The public prop contract and the exported width/margin constants
 * are unchanged; the one addition is an optional `persistKey` for size memory, so consumers that opt out stay
 * untouched.
 *
 * Three things the package leaves to the caller are handled here:
 *  - Placement + size: the window seeds from an `initialScreen` anchor pre-clamped to the board/map surface
 *    rect (`clipRect`) so it opens fully inside the surface. Width comes from the per-consumer constant;
 *    height defaults to `DEFAULT_WINDOW_HEIGHT` or the remembered size. Drag + corner-resize then clamp to the
 *    viewport (package default) within min/max. The body scrolls inside the fixed frame.
 *  - Size memory: when `persistKey` is set, the last committed size is loaded as the initial size and saved on
 *    resize-commit. Position is never persisted - a window re-anchors to its element on each open. Stored sizes
 *    are clamped to the current bounds on load, so a bad or stale entry can never place an unusable window.
 *  - Pointer bubbling: the package portals to <body>, so React synthetic events still bubble up the React tree
 *    to the board's deselect / pan handlers. The wrapper below stops the pointer + click synthetics (and the
 *    package stops the context menu), so interacting with a window never deselects or pans behind it.
 *
 * The pop-in animation (`animateIn`) is the package default; its stylesheet zeroes it under
 * `prefers-reduced-motion`, so reduced-motion users get no animation without extra gating.
 */
const WINDOW_THEME_TOKENS = {
   '--paw-surface': 'color-mix(in oklab, var(--popover) 95%, transparent)',
   '--paw-border': 'var(--border)',
   '--paw-text': 'var(--foreground)',
   '--paw-muted': 'var(--muted-foreground)',
   '--paw-accent': 'var(--foreground)',
   '--paw-close-hover': 'var(--muted)',
   '--paw-radius': 'var(--radius)',
   // Mirrors the app's `shadow-lg`; a drop shadow is not a palette surface, so it stays a literal like the utility.
   '--paw-shadow': '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
} as CSSProperties;

/** Default window z-index, in the app's existing z-50 band (not the package's 9000 default). */
const DEFAULT_WINDOW_Z = 50;

/** A finite number within [min, max], else the fallback. Guards a stale / corrupt stored dimension. */
function clampDimension(value: number | undefined, min: number, max: number, fallback: number): number {
   if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
   return Math.min(Math.max(value, min), max);
}

export function BoardFloatingWindow({
   initialScreen,
   clipRect,
   width,
   title,
   leading,
   persistKey,
   zIndex,
   onFocus,
   onClose,
   children,
}: {
   initialScreen: { x: number; y: number };
   clipRect: { left: number; top: number; width: number; height: number };
   width: number;
   title: string;
   /** Optional accessory rendered before the title (e.g. a coloured type glyph). */
   leading?: ReactNode;
   /** Stable key under which this window kind's size is remembered. Omit for no persistence. */
   persistKey?: string;
   /** Per-window z-index, for stacking multiple open windows. Defaults to the single-window z-50 band. */
   zIndex?: number;
   /** Invoked on a pointer-down anywhere in the window, to bring it to front. */
   onFocus?: () => void;
   onClose: () => void;
   children: ReactNode;
}) {
   const { t } = useTranslation();

   // Bind the per-window z-index into the shared token block (kept out of the constant so each window stacks).
   const windowStyle = { ...WINDOW_THEME_TOKENS, '--paw-z': String(zIndex ?? DEFAULT_WINDOW_Z) } as CSSProperties;

   const storedSize = useAppSettingsStore((state) => (persistKey ? state.windowSizes[persistKey] : undefined));
   const setWindowSize = useAppSettingsStore((state) => state.actions.setWindowSize);

   // Width falls back to the per-consumer constant; height to the default (or the remembered size). Read only at
   // mount by the package - later store writes re-render but the package keeps its live size.
   const initialSize = {
      width: clampDimension(storedSize?.width, WINDOW_MIN_WIDTH, WINDOW_MAX_WIDTH, width),
      height: clampDimension(storedSize?.height, WINDOW_MIN_HEIGHT, WINDOW_MAX_HEIGHT, DEFAULT_WINDOW_HEIGHT),
   };

   // Seed the top-left from the anchor, pre-clamped so the sized window sits fully inside the surface rect.
   const minX = clipRect.left + BOARD_WINDOW_MARGIN;
   const maxX = Math.max(minX, clipRect.left + clipRect.width - initialSize.width - BOARD_WINDOW_MARGIN);
   const minY = clipRect.top + BOARD_WINDOW_MARGIN;
   const maxY = Math.max(minY, clipRect.top + clipRect.height - initialSize.height - BOARD_WINDOW_MARGIN);
   const initialPosition = {
      left: Math.min(Math.max(initialScreen.x, minX), maxX),
      top: Math.min(Math.max(initialScreen.y, minY), maxY),
   };

   return (
      // Empty in the DOM (the window portals to <body>), but a React-tree ancestor of the portal: pointer +
      // click synthetics bubble here and stop, so they never reach the board's deselect / pan handlers.
      <div
         style={{ display: 'contents' }}
         onPointerDown={(event) => { event.stopPropagation(); onFocus?.(); }}
         onPointerUp={(event) => event.stopPropagation()}
         onClick={(event) => event.stopPropagation()}
      >
         <PopAWindow
            title={title}
            icon={leading}
            initialPosition={initialPosition}
            initialSize={initialSize}
            minSize={{ width: WINDOW_MIN_WIDTH, height: WINDOW_MIN_HEIGHT }}
            maxSize={{ width: WINDOW_MAX_WIDTH, height: WINDOW_MAX_HEIGHT }}
            margin={BOARD_WINDOW_MARGIN}
            // Fill the frame below the title bar; the Scroller inside scrolls a tall body.
            bodyClassName="flex min-h-0 flex-1 flex-col"
            className="cotm-board-window backdrop-blur-sm"
            style={windowStyle}
            focusOnOpen={false}
            escapeCloses
            sheetFallback={false}
            onGeometryCommit={persistKey ? (geometry) => setWindowSize(persistKey, { width: geometry.width, height: geometry.height }) : undefined}
            stopContextMenuPropagation
            closeIcon={<X className="h-4 w-4" />}
            closeLabel={t('Common.close')}
            onClose={onClose}
         >
            <Scroller className="min-h-0 flex-1">{children}</Scroller>
         </PopAWindow>
      </div>
   );
}
