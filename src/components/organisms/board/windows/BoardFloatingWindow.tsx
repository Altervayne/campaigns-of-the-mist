// -- React Imports --
import { useRef, useState } from 'react';
import type { ComponentProps, CSSProperties, ReactNode, SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { X } from 'lucide-react';

// -- Package Imports --
import { clampWindowPosition, PopAWindow } from 'react-pop-a-window';
import 'react-pop-a-window/styles.css';

// -- Basic UI Imports --
import { Scroller } from '@/components/ui/Scroller';

// -- Hook Imports --
import { useWindowFlash } from '@/hooks/useWindowFlash';

// -- Store Imports --
import { useAppSettingsStore } from '@/lib/stores/appSettingsStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';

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
/** Default z-index for board windows: below Radix popovers and dialogs (z-50), level with the map window base. */
export const BOARD_WINDOW_Z = 40;

/*
 * Thin adapter over `react-pop-a-window` - the app's own package for non-modal, draggable, resizable floating
 * windows. The package themes through `--paw-*` custom properties; those are bound to the app's theme tokens so
 * the shell stays palette-adaptive across game / custom themes and light-dark (the tokens already flip under
 * `.dark`, so no `paw-dark` class is needed). Every prop beyond the original contract is optional, so consumers
 * that opt out stay untouched.
 *
 * Three things the package leaves to the caller are handled here:
 *  - Placement + size: the window seeds from an `initialScreen` anchor pre-clamped to the board/map surface
 *    rect (`clipRect`, or the viewport with `bounds: 'viewport'`) so it opens fully inside the bounds. Width
 *    comes from the per-consumer constant; height defaults to `DEFAULT_WINDOW_HEIGHT` or the remembered size.
 *    Drag + corner-resize then clamp to the viewport (package default) within min/max. The body scrolls inside
 *    the fixed frame.
 *  - Size memory: when `persistKey` is set, the last committed size is loaded as the initial size and saved when a
 *    gesture changes it. The package also reports a size on open, already shrunk to a small screen; that one is
 *    never saved, so opening a window cannot overwrite what the user chose. Position is never persisted - a window re-anchors to its element on each open. Stored sizes
 *    are clamped to the current bounds on load, so a bad or stale entry can never place an unusable window.
 *    A `fixedSize` window skips memory, has no resize grip, and drives the package's size from the prop.
 *  - Pointer bubbling: the package portals to <body>, so React synthetic events still bubble up the React tree
 *    to the board's deselect / pan handlers. The package stops presses, clicks and the context menu, and the
 *    root handlers below stop the pointer-up, so interacting with a window never deselects or pans behind it.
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

// Front / back drop shadows; literals for the same reason as `--paw-shadow` above.
const FOCUS_SHADOWS = {
   front: '0 18px 36px -8px rgb(0 0 0 / 0.32), 0 6px 10px -4px rgb(0 0 0 / 0.2)',
   back: '0 2px 6px -2px rgb(0 0 0 / 0.16)',
} as const;

const stopPropagation = (event: SyntheticEvent) => event.stopPropagation();

// Front / back title emphasis. Important, since the package stylesheet sits outside the utility layer.
const FOCUS_TITLES = {
   front: 'font-bold!',
   back: 'font-medium! text-muted-foreground!',
} as const;

/** A finite number within [min, max], else the fallback. Guards a stale / corrupt stored dimension. */
function clampDimension(value: number | undefined, min: number, max: number, fallback: number): number {
   if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
   return Math.min(Math.max(value, min), max);
}

export function BoardFloatingWindow({
   initialScreen,
   clipRect,
   bounds = 'surface',
   width,
   height,
   fixedSize,
   minSize,
   title,
   leading,
   headerActions,
   bodyHeader,
   bodyFooter,
   scrollContentClassName,
   className,
   titleBarClassName,
   rootProps,
   focusState,
   flash,
   escapeCloses = true,
   persistKey,
   zIndex,
   onFocus,
   onClose,
   children,
}: {
   initialScreen: { x: number; y: number };
   /** Surface rect the seed is clamped to. Falls back to the viewport when omitted. */
   clipRect?: { left: number; top: number; width: number; height: number };
   /** What the seed clamps against: the surface `clipRect` (default) or the whole viewport. */
   bounds?: 'surface' | 'viewport';
   width: number;
   /** First-open height when nothing is remembered. Defaults to `DEFAULT_WINDOW_HEIGHT`. */
   height?: number;
   /** Locks the window to this size, following later changes: no user resize and no remembered size (`persistKey` is ignored). */
   fixedSize?: { width: number; height: number };
   /** Overrides the shared resize floor, for consumers smaller than the default. */
   minSize?: { width: number; height: number };
   title: string;
   /** Optional accessory rendered before the title (e.g. a coloured type glyph). */
   leading?: ReactNode;
   /** Extra title-bar controls between the title and the close button. */
   headerActions?: ReactNode;
   /** Rendered between the title bar and the scrolling body. */
   bodyHeader?: ReactNode;
   /** Rendered below the scrolling body. */
   bodyFooter?: ReactNode;
   /** Classes for the scroller's content box, which is at least the body's height. */
   scrollContentClassName?: string;
   /** Extra class on the window root. */
   className?: string;
   /** Extra class on the title bar. */
   titleBarClassName?: string;
   /** Extra attributes on the window root, such as a `data-*` key. */
   rootProps?: ComponentProps<typeof PopAWindow>['rootProps'];
   /** Front / back emphasis for stacked windows. Unset keeps the neutral look. */
   focusState?: 'front' | 'back';
   /** Nonce; each new value plays the attention ring once. */
   flash?: number;
   /** When Escape closes the window; see the package. `'inside'` ignores one pressed outside the window. */
   escapeCloses?: ComponentProps<typeof PopAWindow>['escapeCloses'];
   /** Stable key under which this window kind's size is remembered. Omit for no persistence. */
   persistKey?: string;
   /** Per-window z-index, for stacking multiple open windows. Defaults to `BOARD_WINDOW_Z`. */
   zIndex?: number;
   /** Invoked on a pointer-down anywhere in the window, to bring it to front. */
   onFocus?: () => void;
   onClose: () => void;
   children: ReactNode;
}) {
   const { t } = useTranslation();
   const flashClass = useWindowFlash(flash);

   // Bind the per-window z-index into the shared token block (kept out of the constant so each window stacks).
   const windowStyle = {
      ...WINDOW_THEME_TOKENS,
      ...(focusState ? { '--paw-shadow': FOCUS_SHADOWS[focusState] } : null),
      '--paw-z': String(zIndex ?? BOARD_WINDOW_Z),
   } as CSSProperties;

   const sizeKey = fixedSize ? undefined : persistKey;
   const storedSize = useAppSettingsStore((state) => (sizeKey ? state.windowSizes[sizeKey] : undefined));
   const setWindowSize = useAppSettingsStore((state) => state.actions.setWindowSize);

   const minWidth = minSize?.width ?? WINDOW_MIN_WIDTH;
   const minHeight = minSize?.height ?? WINDOW_MIN_HEIGHT;

   // Width falls back to the per-consumer constant; height to the default (or the remembered size). Read only at
   // mount by the package - later store writes re-render but the package keeps its live size.
   const initialSize = fixedSize ?? {
      width: clampDimension(storedSize?.width, minWidth, WINDOW_MAX_WIDTH, width),
      height: clampDimension(storedSize?.height, minHeight, WINDOW_MAX_HEIGHT, height ?? DEFAULT_WINDOW_HEIGHT),
   };

   // The package seeds its size once, so a window that turns from fixed to resizable (or back) remounts the
   // package window to take its new initial size. The remount keeps the seed position and skips the pop-in.
   const sizeMode = fixedSize ? 'fixed' : 'free';
   const [mountedMode, setMountedMode] = useState({ mode: sizeMode, switched: false });
   if (mountedMode.mode !== sizeMode) setMountedMode({ mode: sizeMode, switched: true });

   // Seed the top-left from the anchor, pre-clamped so the sized window sits fully inside the bounds.
   const seedBounds = bounds === 'surface' && clipRect
      ? clipRect
      : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
   const initialPosition = clampWindowPosition({ left: initialScreen.x, top: initialScreen.y }, initialSize, seedBounds, BOARD_WINDOW_MARGIN);

   // The first report is the opening size, not a choice of the user's.
   const committedSize = useRef<{ width: number; height: number } | null>(null);
   const commitSize = ({ width: nextWidth, height: nextHeight }: { width: number; height: number }) => {
      const last = committedSize.current;
      committedSize.current = { width: nextWidth, height: nextHeight };
      if (!sizeKey || !last || (last.width === nextWidth && last.height === nextHeight)) return;
      setWindowSize(sizeKey, { width: nextWidth, height: nextHeight });
   };

   return (
      <PopAWindow
         key={sizeMode}
         animateIn={!mountedMode.switched}
         title={title}
         icon={leading}
         initialPosition={initialPosition}
         initialSize={initialSize}
         // A fixed window is sized by its owner, so it follows the prop when the content's size changes.
         size={fixedSize}
         resizable={!fixedSize}
         minSize={{ width: minWidth, height: minHeight }}
         maxSize={{ width: WINDOW_MAX_WIDTH, height: WINDOW_MAX_HEIGHT }}
         margin={BOARD_WINDOW_MARGIN}
         headerActions={headerActions}
         // Fill the frame below the title bar; the Scroller inside scrolls a tall body.
         bodyClassName="flex min-h-0 flex-1 flex-col"
         className={cn(
            'cotm-board-window backdrop-blur-sm',
            flashClass,
            className,
         )}
         style={windowStyle}
         classNames={{ titleBar: titleBarClassName, title: focusState && FOCUS_TITLES[focusState] }}
         rootProps={{ ...rootProps, onPointerDown: onFocus, onPointerUp: stopPropagation }}
         focusOnOpen={false}
         escapeCloses={escapeCloses}
         sheetFallback={false}
         onGeometryCommit={sizeKey ? commitSize : undefined}
         stopContextMenuPropagation
         stopPointerPropagation
         closeIcon={<X className="h-4 w-4" />}
         closeLabel={t('Common.close')}
         resizeLabel={t('Common.resizeWindow')}
         onClose={onClose}
      >
         {bodyHeader}
         <Scroller className="min-h-0 flex-1" viewportClassName={scrollContentClassName}>{children}</Scroller>
         {bodyFooter}
      </PopAWindow>
   );
}
