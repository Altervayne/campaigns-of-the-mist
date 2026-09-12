// -- React Imports --
import { memo, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { screenDeltaToWorld } from '@/lib/board/boardCoordinates';
import { MIN_ITEM_SIZE, computeResize, effectiveHeight, fitContentHeight, fitContentWidth, pinResize, shouldSyncMeasuredHeight, shouldSyncMeasuredSize } from '@/lib/board/boardResize';
import { computeResizeSnap } from '@/lib/board/boardSnapping';
import { SNAP_PX } from './boardCanvasConstants';
import { isRotatableKind, rotatedResize, rotatedTopExtra } from '@/lib/board/boardRotation';
import { imageBoxShadowCss } from '@/lib/board/imageStyle';
import { COLLAPSED_BAR_WIDTH, zoneCollapsedBarHeight, zoneTitleBarHeight } from '@/lib/board/zoneHeader';
import { EXPANDED_CARD_SIZE } from '@/lib/board/embedDrawerItem';
import { isExpandedCardItem } from '@/lib/board/expandedCardItem';

// -- Component Imports --
import { BoardItemBody } from './items/BoardItemBody';
import { BoardItemToolbar } from './BoardItemToolbar';

// -- Custom Hooks --
import { useBoardItemRotate } from '@/hooks/board/useBoardItemRotate';

// -- Type Imports --
import type { BoardItem, BoardItemContent, BoardItemKind } from '@/lib/types/board';
import type { ResizePatch } from '@/lib/board/boardCommands';
import type { DistanceBadge, GuideSegment, Rect as SnapRect } from '@/lib/board/boardSnapping';

/*
 * The chrome for one board item: the positioned box, the selection ring, a single
 * bottom-right resize grip, and the floating action toolbar. The body is delegated to
 * {@link BoardItemBody} and is purely content - move is the toolbar's grip, NOT a body
 * drag, so clicking into a post-it/journal edits text without a move stealing the pointer.
 *
 * Move and resize use plain pointer math (NOT dnd-kit, which is reserved for the
 * cross-surface drawer->board drop). The gesture is tracked in LOCAL state and rendered
 * live; exactly one command is dispatched on pointer-up, so one drag = one undo step.
 * Screen deltas divide by zoom so the box tracks the cursor at any zoom.
 */

/** Resize-grip hit size in screen px (counter-scaled by zoom so it stays constant on screen). */
const HANDLE_SCREEN_SIZE = 14;

/** Gap from the box's top edge to the rotate knob, in screen px (counter-scaled by zoom). */

/** Selection-outline thickness in screen px (counter-scaled by zoom, like the grip, so it never thins out at low zoom). */
const RING_SCREEN_PX = 2;

/**
 * Pin resize bounds (world px); the box scales a pin aspect-locked (square) between them. PIN_MIN sits
 * below the global MIN_ITEM_SIZE deliberately: a pin's default footprint is smaller, so its floor must be
 * under it.
 */
const PIN_MIN = 16;
const PIN_MAX = 96;

/**
 * Kinds whose content height is the MINIMUM height (no internal scroll): the box measures its
 * content as a floor - it can be dragged taller (2D resize) but never shorter than the content,
 * and auto-grows when the content exceeds the current height. (Reusable by future form-like kinds.)
 */
const MIN_HEIGHT_KINDS = new Set<BoardItemKind>(['dice-tray', 'roll-table']);
const isMinHeight = (kind: BoardItemKind): boolean => MIN_HEIGHT_KINDS.has(kind);

/**
 * Kinds whose height FITS their content exactly - it grows AND shrinks to hug the measured content
 * (no manual resize; these are bare embeds). The character element tracks its theme rows so removing
 * a card shortens it, unlike the grow-only min-height floor.
 */
const FIT_CONTENT_KINDS = new Set<BoardItemKind>(['character']);
const isFitContent = (kind: BoardItemKind): boolean => FIT_CONTENT_KINDS.has(kind);

/**
 * Kinds whose WIDTH fits their content exactly - grows AND shrinks to hug the measured width (no
 * manual resize). A board card has no width grip; its width is purely content-driven (one face in
 * flip, two side by side), so it width-fits while its height stays static (the card is a fixed h-150).
 */
const FIT_WIDTH_KINDS = new Set<BoardItemKind>(['card']);
const isFitWidth = (kind: BoardItemKind): boolean => FIT_WIDTH_KINDS.has(kind);

/**
 * Kinds whose box fits its content on BOTH axes - it grows AND shrinks to hug the measured text (no
 * manual resize). A bare text element auto-hugs as you type; scoped to text for now (drawing/portals may
 * share it later - don't generalize prematurely).
 */
const FIT_BOTH_KINDS = new Set<BoardItemKind>(['text']);
const isFitBoth = (kind: BoardItemKind): boolean => FIT_BOTH_KINDS.has(kind);

/** Any of these behaviours measures content into the box; only the synced axis + rule differ. */
const measuresContent = (kind: BoardItemKind): boolean => isMinHeight(kind) || isFitContent(kind) || isFitWidth(kind) || isFitBoth(kind);

interface BoardItemBoxProps {
   item: BoardItem;
   /** In the selection set (draws the ring). */
   isSelected: boolean;
   /** The ONLY selected item: shows the per-item toolbar + resize grip (suppressed in a multi-selection). */
   soleSelected: boolean;
   /** In its text-edit sub-state (post-it / journal / text only): the body mounts the focused editor. */
   isEditing: boolean;
   /** World-px to push the toolbar down so it clears the clip's top edge (a tall item off the top); 0/undefined = no clamp. */
   toolbarClamp?: number;
   /** World-px to slide the toolbar sideways so it clears the clip's left/right edge; 0/undefined = no clamp. */
   toolbarClampX?: number;
   /** Measures the toolbar for those clamps; the canvas owns the arithmetic. */
   toolbarMeasureRef: (node: HTMLDivElement | null) => void;
   /** The canvas's selection-toolbar overlay node: the sole-selection bar portals here so it stacks above the board name pill. */
   toolbarOverlay: HTMLElement | null;
   /** A zone's member count, for its collapsed-bar badge (undefined for non-zones). */
   memberCount?: number;
   /** Current zoom, so screen deltas convert to world deltas and chrome stays screen-constant. */
   zoom: number;
   /** Live world offset during an active group move (null when idle); renders the box at the offset. */
   moveDelta: { x: number; y: number } | null;
   /** A canvas gesture (pan / marquee / move) is live, so the hover ring stays suppressed. */
   interacting: boolean;
   /** Selects this item; `additive` (Shift/Ctrl) toggles it in/out of the set instead of replacing. */
   onSelect: (id: string, additive: boolean) => void;
   /** A non-text item's body press: the canvas owns the deferred move / marquee / select decision. */
   onItemPointerDown: (id: string, event: ReactPointerEvent) => void;
   /** A double-click's deep action (challenge card expand); a no-op for kinds without one. */
   onDeepAction: (id: string) => void;
   /** Pointer-down on the move grip; the canvas owns the (group-aware) move gesture. */
   onMoveStart: (id: string, event: ReactPointerEvent) => void;
   onResize: (id: string, patch: ResizePatch) => void;
   /** Commits an absolute rotation (degrees) for this item (undoable). */
   onRotate: (id: string, rotation: number) => void;
   /** Non-undoable size write for the auto-height follow (measured content height). */
   onSyncSize: (id: string, size: { width?: number; height?: number }) => void;
   onUpdateContent: (id: string, content: BoardItemContent) => void;
   /** Direct (non-undoable) cache write for a reference item's last-known snapshot. */
   onCacheLastKnown: (id: string, content: BoardItemContent) => void;
   /** Direct (non-undoable) adopt of a Save-As drawer id onto a copy item's source link. */
   onAdoptSource: (id: string, sourceDrawerItemId: string) => void;
   onBringToFront: (id: string) => void;
   onSendToBack: (id: string) => void;
   onDelete: (id: string) => void;
   /** Starts a connect drag from this item's connect handle (not a move). */
   onConnectStart: (id: string, event: ReactPointerEvent) => void;
   /** Opens the portal restyle editor window, anchored at the click point (a portal's Edit affordance). */
   onRequestEditPortal: (itemId: string, screen: { x: number; y: number }) => void;
   /** Opens the target picker in retarget mode (a dead portal's Relink), anchored at the click point. */
   onRequestRelinkPortal: (itemId: string, screen: { x: number; y: number }) => void;
   /** Caches a portal's live-resolved target name into `lastKnownName` (a direct, non-undoable write). */
   onCachePortalName: (itemId: string, name: string) => void;
   /** Lower bound for the resize (a zone passes its member extent); each axis defaults to MIN_ITEM_SIZE. */
   resizeMin?: { width: number; height: number };
   /** The other spatial items' rects (connections excluded) for a Shift-held resize snap; captured once at
    *  resize-start. Omitted when the surface has no snap targets to offer. */
   resizeSnapTargetsFor?: (excludeId: string) => SnapRect[];
   /** Reports the live resize-snap alignment guides and equal-size badges (empty to clear) into the shared move-snap overlay. */
   onResizeSnapGuides?: (guides: GuideSegment[], badges: DistanceBadge[]) => void;
   /** Stacking band for this box: selection raises it via z-index, NOT a DOM re-order (no remount). */
   zIndex?: number;
   /** Board tag filter, dim mode: the item carries a hidden tag, so it renders faded but stays interactive. */
   dimmed?: boolean;
   /** Board tag filter, hide mode: the item carries a hidden tag, so it is removed from the surface. */
   filteredOut?: boolean;
}

/** A live drag rect during a move/resize gesture (world coords); `null` when idle. */
interface DragRect {
   x: number;
   y: number;
   width: number;
   height: number;
}

/*
 * Memoized: BoardView re-renders on every viewport change (it subscribes to `viewport`), so without this
 * a pan would re-render EVERY box (and re-run each embed's store selector). On a pan the props are all
 * shallow-stable - `zoom` is the same number (only a ZOOM changes it, and then every box SHOULD re-render
 * to rescale its grip), the callbacks are `useCallback`/store-stable, and `item`/`isSelected`/`zIndex` are
 * unchanged - so the default shallow compare skips the whole set. A move/resize/select/zoom still flows
 * through (those props do change). Zones alone re-render on pan (their `resizeMin` is a fresh object), but
 * they are few.
 */
export const BoardItemBox = memo(function BoardItemBox({
   item,
   isSelected,
   soleSelected,
   isEditing,
   toolbarClamp,
   toolbarClampX,
   toolbarMeasureRef,
   toolbarOverlay,
   memberCount,
   zoom,
   moveDelta,
   interacting,
   onSelect,
   onItemPointerDown,
   onDeepAction,
   onMoveStart,
   onResize,
   onRotate,
   onSyncSize,
   onUpdateContent,
   onCacheLastKnown,
   onAdoptSource,
   onBringToFront,
   onSendToBack,
   onDelete,
   onConnectStart,
   onRequestEditPortal,
   onRequestRelinkPortal,
   onCachePortalName,
   resizeMin,
   resizeSnapTargetsFor,
   onResizeSnapGuides,
   zIndex,
   dimmed,
   filteredOut,
}: BoardItemBoxProps) {
   const { t } = useTranslation();
   // Live resize rect (full rect during a resize); the commit reads from the ref so it
   // never depends on a stale closure. The group move offset is owned by the canvas and
   // arrives as `moveDelta`.
   const [resizeRect, setResizeRect] = useState<DragRect | null>(null);
   const resizeStart = useRef<{ x: number; y: number; orig: DragRect; rect: DragRect } | null>(null);
   // The snap targets (the other items' rects), fixed for the resize gesture; captured once at resize-start
   // so a Shift-held sample never re-reads the store.
   const resizeSnapTargets = useRef<SnapRect[]>([]);

   // Rotation gesture (free-form kinds only): the live angle drives the box transform; the stored angle
   // otherwise. The resize-while-rotated math reads the stored angle, which never changes mid-resize.
   const isRotatable = isRotatableKind(item.kind);
   // A pin is a round dot: borderless container, circular ring, aspect-locked (square) resize.
   const isPin = item.kind === 'pin';
   const rotate = useBoardItemRotate({ item, onRotate });
   const rotation = rotate.liveRotation ?? item.rotation ?? 0;

   // The toolbar's per-kind slot, state-backed so the body re-renders to portal into it
   // once it mounts (and portals nothing while the item is unselected and the bar is gone).
   const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);
   // A non-clipped slot anchored to the box's right edge (outside the body's overflow-hidden),
   // for chrome that must protrude past the box - the journal's bookmark tabs. Always present
   // (tabs show when unselected too); state-backed like the toolbar slot.
   const [sideSlot, setSideSlot] = useState<HTMLDivElement | null>(null);

   // Pointer hover over the box body, driving the faint "you can drag me" ring. Local (one item hovers at
   // a time); the ring is gated off while a canvas gesture runs (`interacting`) and for text kinds.
   const [hovered, setHovered] = useState(false);

   // An expanded challenge card is a FIXED landscape sheet, not the portrait fit-width card: it opts
   // out of every content-measure so the box uses the exact expanded footprint (see below), bypassing
   // the ResizeObserver that hugs the card's own width.
   const isExpandedCard = isExpandedCardItem(item);
   const minHeight = isMinHeight(item.kind);
   const fitContent = isFitContent(item.kind);
   const fitWidth = isFitWidth(item.kind) && !isExpandedCard;
   const fitBoth = isFitBoth(item.kind);
   const measures = measuresContent(item.kind) && !isExpandedCard;
   // A measured kind drives one axis from its content. HEIGHT kinds: the wrapper fills the body and
   // grows with content (min-h-full); the natural height is its height MINUS any flexible fill spacer
   // (a kind that pins a footer marks the spacer with data-board-fill-spacer, so the slack lives in the
   // spacer, not below the content). A MIN-HEIGHT kind treats the measure as a floor (drag taller, never
   // shorter than content); a FIT-CONTENT kind tracks it exactly (grow and shrink). A FIT-WIDTH kind
   // (a card) instead hugs its natural WIDTH - one face in flip, two side by side - its height static.
   // offsetWidth/offsetHeight are layout px = world units regardless of the world-layer scale. All write
   // back via the non-undoable sync, guarded by the epsilon so the observer settles instead of looping.
   const measureRef = useRef<HTMLDivElement | null>(null);
   const [contentHeight, setContentHeight] = useState(0);
   const [contentWidth, setContentWidth] = useState(0);
   useEffect(() => {
      if (!measures) return;
      const el = measureRef.current;
      if (!el) return;
      // The observer fires on observe(), so the first measure runs without a synchronous setState
      // in the effect body. The spacer is observed too: when content grows inside an already-tall
      // box the wrapper's own size doesn't change, but the spacer shrinks - that must re-measure.
      const measure = () => {
         // A width-fitting kind measures off a w-fit wrapper, so offsetWidth reads the true content width
         // (a card's 1-/2-face width, a text element's widest line). A fit-WIDTH card stops there (static
         // height); a fit-BOTH text element measures its height too.
         if (fitWidth || fitBoth) {
            const measuredWidth = Math.round(el.offsetWidth);
            if (measuredWidth > 0) {
               setContentWidth(measuredWidth);
               if (shouldSyncMeasuredSize('fit', measuredWidth, item.width)) {
                  onSyncSize(item.id, { width: measuredWidth });
               }
            }
            if (fitWidth) return;
         }
         const spacer = el.querySelector<HTMLElement>('[data-board-fill-spacer]');
         const measured = Math.round(el.offsetHeight - (spacer?.offsetHeight ?? 0));
         if (measured <= 0) return;
         setContentHeight(measured);
         if (shouldSyncMeasuredHeight(fitContent || fitBoth ? 'fit' : 'min', measured, item.height)) {
            onSyncSize(item.id, { height: measured });
         }
      };
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      const spacer = el.querySelector('[data-board-fill-spacer]');
      if (spacer) observer.observe(spacer);
      return () => observer.disconnect();
   }, [measures, fitContent, fitWidth, fitBoth, item.id, item.height, item.width, onSyncSize]);

   // The rect to render: a live resize wins, else the base rect plus any active group-move offset.
   const rect: DragRect = resizeRect ?? {
      x: item.x + (moveDelta?.x ?? 0),
      y: item.y + (moveDelta?.y ?? 0),
      width: item.width,
      height: item.height,
   };

   // ==================
   //  Body press (move / select / enter-editing, deferred to the canvas)
   // ==================

   // Every kind routes its body press to the canvas, which defers it into a move / marquee / select by drag
   // distance. A text kind's plain click also promotes it to editing; while it IS editing, its own field
   // overlays the body and stops the pointer, so this handler only fires on the non-editing (rendered) view.
   const handleBodyPointerDown = (event: ReactPointerEvent) => {
      if (event.button !== 0) return; // right-click selection + menu is handled by the canvas
      // A portalled dialog (the stencil picker / image cropper) is a React descendant of this item, so its
      // presses bubble here; ignore them - both the dialog surface and its overlay - so dragging inside the
      // modal never moves the item behind it.
      if (event.target instanceof Element && event.target.closest('[role="dialog"], [data-slot="dialog-overlay"]')) return;
      event.stopPropagation(); // don't start a background marquee / pan
      onItemPointerDown(item.id, event);
   };

   // ==================
   //  Resize (single bottom-right grip)
   // ==================

   const handleResizePointerDown = (event: ReactPointerEvent) => {
      if (event.button !== 0) return; // right-click is for the radial menu, not a resize
      event.stopPropagation();
      onSelect(item.id, false);
      const orig = { x: item.x, y: item.y, width: item.width, height: item.height };
      resizeStart.current = { x: event.clientX, y: event.clientY, orig, rect: orig };
      resizeSnapTargets.current = resizeSnapTargetsFor?.(item.id) ?? [];
      setResizeRect(orig);
      event.currentTarget.setPointerCapture(event.pointerId);
   };

   const handleResizePointerMove = (event: ReactPointerEvent) => {
      const start = resizeStart.current;
      if (!start) return;
      const delta = screenDeltaToWorld(event.clientX - start.x, event.clientY - start.y, zoom);
      // 2D resize; a min-height item floors its height at the live content height, and a zone floors
      // both axes at `resizeMin` (its member extent), so neither can be dragged smaller than it holds.
      // An image portal poster locks to its crop aspect so it keeps its shape (the full image always shows).
      const posterAspect = item.content.kind === 'portal' && item.content.style.visual?.kind === 'image' && item.content.style.visual.mode === 'poster'
         ? item.content.style.visual.aspect
         : undefined;
      const min = {
         width: resizeMin?.width ?? MIN_ITEM_SIZE,
         height: minHeight ? Math.max(MIN_ITEM_SIZE, contentHeight) : resizeMin?.height ?? MIN_ITEM_SIZE,
      };
      // A rotated box grows along its LOCAL axes and repositions so the opposite corner stays pinned; an
      // unrotated box keeps the exact grow-from-top-left path (x/y fixed). Only post-its/images are both
      // rotatable and grip-resizable, so the aspect-locked poster path never coincides with rotation. A pin
      // scales aspect-locked (square) between PIN_MIN and PIN_MAX; it is never rotatable, so it never meets
      // the rotated path.
      const next = item.rotation
         ? rotatedResize(start.orig, delta, item.rotation, min)
         : isPin
            ? pinResize(start.orig, delta, PIN_MIN, PIN_MAX)
            : computeResize(start.orig, delta, min, posterAspect);
      // Shift snaps the moving right/bottom edges to the other items' anchors (read live, so a press/release
      // toggles it mid-resize). Guides render in the shared move-snap overlay. A rotated box grows along its
      // local axes (a different assumption), an aspect-locked poster must keep its ratio, and a pin's 1:1 lock
      // fights an edge snap, so all three skip snap.
      let sized = next;
      if (event.shiftKey && !item.rotation && !isPin && posterAspect === undefined) {
         const snap = computeResizeSnap(next, resizeSnapTargets.current, SNAP_PX / zoom, min.width, min.height);
         sized = { ...next, width: snap.width, height: snap.height };
         onResizeSnapGuides?.(snap.guides, snap.badges);
      } else {
         onResizeSnapGuides?.([], []);
      }
      start.rect = sized;
      setResizeRect(sized);
   };

   const handleResizePointerUp = (event: ReactPointerEvent) => {
      const start = resizeStart.current;
      resizeStart.current = null;
      onResizeSnapGuides?.([], []);
      // Commit (and clear the live rect) before releasing capture, so the resize can't be lost if the
      // release throws. An unrotated bottom-right resize only grows the size (x/y never move); a rotated
      // one also repositions to pin the opposite corner, so it carries x/y too. The dragged size is the
      // user's (undoable) choice; a min-height item's move already floored it.
      if (start) {
         onResize(item.id, item.rotation
            ? { width: start.rect.width, height: start.rect.height, x: start.rect.x, y: start.rect.y }
            : { width: start.rect.width, height: start.rect.height });
      }
      setResizeRect(null);
      event.currentTarget.releasePointerCapture(event.pointerId);
   };

   // ==================
   //  Render
   // ==================

   const gripSize = HANDLE_SCREEN_SIZE / zoom;
   // The selection outline lives inside the scaled world layer, so a fixed world width would thin to
   // nothing at low zoom; counter-scale it to a constant on-screen weight, same as the grip.
   const outlineWidth = RING_SCREEN_PX / zoom;
   // A card/tracker embed, a character reference, a note tile, and a portal ARE their own panels: each
   // carries its own border, background, and shape, so the box adds no chrome (no second border/shadow) -
   // just a selection ring, and it never clips (the panel owns its own rounding + overflow). A portal owns
   // its button surface + hover/dead states. A bare text element joins this set as the extreme case: NO
   // panel at all - just styled text on the canvas, the box contributing only a selection ring. A drawing
   // layer is the same - only its strokes paint (which freely overflow the loose box), no chrome.
   const isEmbed = item.kind === 'card' || item.kind === 'tracker' || item.kind === 'character' || item.kind === 'note' || item.kind === 'portal' || item.kind === 'text' || item.kind === 'drawing';
   // A stenciled image is a shape, not a rectangle: it drops the panel border + shadow (which would frame
   // the transparent corners as a rectangle), keeping only the selection ring. A preset or library mask counts.
   const isMaskedImage = item.content.kind === 'image' && (!!item.content.maskId || !!item.content.stencilId);
   // A framed image draws its own matte / tape / slide dressing, so the box drops the same rectangular panel
   // chrome as a masked one (the frame owns the border + shadow). Only when unmasked - a mask hides the frame.
   const isFramedImage = item.content.kind === 'image' && !!item.content.frame && !isMaskedImage;
   // A tape frame's strips overhang onto the board, so its box must NOT clip; the `<img>` (object-cover)
   // still fills the box exactly, so only the absolutely-positioned tape spills past the edge.
   const isTapeFramed = item.content.kind === 'image' && item.content.frame === 'tape' && !isMaskedImage;
   // An unmasked image's configured drop-shadow is drawn as THIS box's own box-shadow (an element's own
   // shadow is not clipped by its own overflow, whereas one on the inner image body would be). A masked
   // image instead uses a shape-following drop-shadow on the `<img>`, which the box must not clip.
   const imageBoxShadow = item.content.kind === 'image' && !isMaskedImage ? imageBoxShadowCss(item.content.shadow) : undefined;
   // A note tile is a WINDOWED embed: unlike the fixed card/tracker/character panels it is freely
   // 2D-resizable (internal scroll), so it keeps the resize grip the other embeds drop. A portal is
   // resizable in every style too (owner override of the auto-hug): its glyph + type scale with the box.
   const isResizableEmbed = item.kind === 'note' || item.kind === 'portal';
   // A zone is a background frame: its tinted rectangle paints inline at the box's band floor (behind its
   // own members, which the flatten bands right above it), and the box here renders the on-top header +
   // chrome - click-through everywhere else so the items sitting inside it stay interactive. Selecting the
   // empty interior is the tinted frame's job.
   const isZone = item.kind === 'zone';
   const zoneContent = item.content.kind === 'zone' ? item.content : undefined;
   const zoneColor = zoneContent?.color;
   // A collapsed zone paints as a compact bar at its origin (frame hidden, members hidden, resize
   // off); its stored width/height are preserved for when it expands.
   const isCollapsedZone = isZone && item.content.kind === 'zone' && item.content.collapsed;
   // The faint drag hint: a soft ring on a hovered, unselected, body-draggable item (the cursor no longer
   // signals it). A zone's body is click-through (it never body-drags), so it alone opts out.
   const showHoverRing = hovered && !isSelected && !interacting && !isZone;
   // A fit-content item renders at its content height exactly; a min-height item never renders below
   // its content (the floor); other kinds use their rect.
   const renderHeight = fitContent || fitBoth
      ? fitContentHeight(rect.height, contentHeight)
      : minHeight
         ? effectiveHeight(rect.height, contentHeight)
         : rect.height;
   // A fit-width card renders at its measured content width exactly (its single/double-face footprint);
   // every other kind keeps its rect width. The synced width feeds the rect-based board systems too.
   // An expanded challenge card renders at the fixed landscape footprint on BOTH axes (its stored
   // portrait width/height are preserved for when it collapses back to a card).
   const boxWidth = isCollapsedZone ? COLLAPSED_BAR_WIDTH : isExpandedCard ? EXPANDED_CARD_SIZE.width : fitWidth || fitBoth ? fitContentWidth(rect.width, contentWidth) : rect.width;
   const boxHeight = isCollapsedZone && zoneContent ? zoneCollapsedBarHeight(zoneContent) : isExpandedCard ? EXPANDED_CARD_SIZE.height : renderHeight;

   const body = (
      <BoardItemBody
         item={item}
         isSelected={isSelected}
         isEditing={isEditing}
         toolbarSlot={toolbarSlot}
         sideSlot={sideSlot}
         memberCount={memberCount}
         onPressStart={handleBodyPointerDown}
         onContentChange={(content) => onUpdateContent(item.id, content)}
         onResize={(patch) => onResize(item.id, patch)}
         onCacheLastKnown={onCacheLastKnown}
         onAdoptSource={onAdoptSource}
         onDelete={onDelete}
         onRequestSelect={() => onSelect(item.id, false)}
         onRequestEditPortal={onRequestEditPortal}
         onRequestRelinkPortal={onRequestRelinkPortal}
         onCachePortalName={onCachePortalName}
      />
   );

   return (
      <div
         data-board-item-id={item.id}
         // Board tag filter: dim fades the item but keeps it usable; hide removes it from the surface.
         className={cn('absolute', isZone && !isCollapsedZone && 'pointer-events-none', dimmed && 'opacity-40')}
         style={{
            left: rect.x,
            top: rect.y,
            width: boxWidth,
            height: boxHeight,
            zIndex,
            transform: rotation ? `rotate(${rotation}deg)` : undefined,
            display: filteredOut ? 'none' : undefined,
         }}
      >
         {/* A zone's tinted rectangle, filling the box behind the header/chrome (a later sibling paints on
             top). It sits at the zone's band, so its own members - banded above it - render over it, while
             a lower-stacked item renders beneath it. A pointer-down on the interior or border routes through
             the same deferred body press as every other kind (re-enabling clicks the click-through box
             suppresses): a plain drag moves the zone (carrying its members), a click with no drag selects it,
             a modifier toggles/marquees; items on top capture their own clicks first. A collapsed zone hides
             its frame (it's the bar below instead). */}
         {isZone && !isCollapsedZone && (
            <div
               onPointerDown={handleBodyPointerDown}
               className={cn('pointer-events-auto absolute inset-0 cursor-default rounded-lg border', !zoneColor && 'border-border bg-foreground/[0.04]')}
               style={zoneColor ? { backgroundColor: `${zoneColor}1f`, borderColor: zoneColor } : undefined}
            />
         )}

         {/* Non-clipped anchor at the box's right edge, for the journal's bookmark tabs to
             protrude into. Rendered BEFORE the body so the tabs tuck behind the page edge: the
             body (positioned, later sibling) paints over their attach point and the selection
             halo stays unbroken; only the protruding part shows. Zero-size, never grabs clicks. */}
         <div ref={setSideSlot} className="absolute left-full top-0" />

         <div
            onPointerDown={handleBodyPointerDown}
            // Toggle the deep view only on a real body double-click. Skip it when the double-click lands on
            // an interactive control (a card's steppers, add / remove buttons, the toolbar) so rapid clicks
            // there never flip the mode, and skip events bubbling the component tree from a portalled dialog
            // (the image cropper), which is a React descendant of this item.
            onDoubleClick={(event) => { if (event.target instanceof Element && event.target.closest('[role="dialog"], button, input, textarea, select, a')) return; onDeepAction(item.id); }}
            onPointerEnter={() => setHovered(true)}
            onPointerLeave={() => setHovered(false)}
            // A collapsed zone's bar carries the zone's tint (matching the expanded frame) so the
            // color survives collapse; an uncolored zone keeps the neutral card bar. The selection /
            // hover outline width/offset are set here (dynamic, counter-scaled) so they hold on-screen weight.
            style={{
               ...(isCollapsedZone && zoneColor ? { backgroundColor: `${zoneColor}1f`, borderColor: zoneColor } : {}),
               ...(isSelected || showHoverRing ? { outlineWidth, outlineOffset: outlineWidth } : {}),
               boxShadow: imageBoxShadow,
            }}
            className={cn(
               // A plain arrow: the body cursor is the regular default (the hand is pan-only now), so it
               // shows no misleading grab or finger; the faint hover ring carries the drag affordance instead.
               'relative h-full w-full cursor-default select-none',
               showHoverRing && 'outline outline-primary/30',
               // An embed brings its own rounded border, so the box neither clips (which would
               // double-round and crop the flip's back face) nor draws chrome. A tape-framed image opts
               // out too, so its strips overhang onto the board; a masked image opts out so its
               // shape-following drop-shadow (on the `<img>`) can spill past the box edge.
               // A pin opts out so a non-circular glyph (and its drop shadow / a pointy tip) isn't cropped
               // to the round box; the ball is a self-clipping round div, so it looks the same either way.
               !isZone && !isEmbed && !isTapeFramed && !isMaskedImage && !isPin && 'overflow-hidden',
               // A collapsed zone IS a solid, clickable bar (the frame is hidden). An expanded zone's
               // body is click-through - the tinted rect + header carry the visuals - with only the
               // selection ring outlining the rectangle. A pin is a round borderless dot; a card/tracker
               // embed is bare (its own visuals) with just a ring; every other kind is a bordered card.
               isCollapsedZone
                  ? cn(
                       'overflow-hidden rounded-md border shadow-sm',
                       !zoneColor && 'bg-card',
                       isSelected ? 'outline outline-primary' : 'hover:border-primary/50',
                       !zoneColor && (isSelected ? 'border-primary' : 'border-border'),
                    )
                  : isZone
                     ? cn('pointer-events-none rounded-lg', isSelected && 'outline outline-primary')
                     : isPin
                        ? cn('rounded-full', isSelected && 'outline outline-primary')
                        : isEmbed
                           // Match the ring radius to the embed's own corners: a card is rounded-xl; a portal
                           // is rounded-md; a bare text element or drawing layer hugs tight (rounded-sm); a
                           // tracker, character, or note tile is rounded-lg.
                           ? cn(item.kind === 'card' ? 'rounded-xl' : item.kind === 'portal' ? 'rounded-md' : item.kind === 'text' || item.kind === 'drawing' ? 'rounded-sm' : 'rounded-lg', isSelected && 'outline outline-primary')
                           : isMaskedImage || isFramedImage
                              ? cn('rounded-md', isSelected && 'outline outline-primary')
                              // A plain image's shadow is opt-in via its style (imageBoxShadow), so no chrome
                              // shadow here; it keeps the card border + rounding.
                              : cn('rounded-md border', isSelected ? 'border-primary outline outline-primary' : 'border-border hover:border-primary/50'),
            )}
         >
            {/* A measured kind wraps the body so the box can measure it. A MIN-HEIGHT kind fills the
                body via a flex column (`min-h-full`) so a pinned footer sits at the bottom and the
                slack lands in its fill spacer. A FIT-CONTENT kind wraps in a plain block sized to its
                natural content (the body's own `flex-1` goes inert outside a flex parent, so it can't
                stretch to the box) - the measure then shrinks as well as grows as rows change. A
                FIT-WIDTH card uses `h-full w-fit`: full height keeps the card's height chain resolved
                from the box, while `w-fit` lets the wrapper exceed the current box (the fixed-width
                faces force min-content past the box) so the true 1-/2-face width is measurable. Others
                render plain. */}
            {measures
               // A fit-BOTH text element measures off a w-max wrapper (max-content, NOT fit-content): a
               // fit-content wrapper would clamp to the box width, so a newly-typed longer line would wrap
               // instead of growing the box. w-max stays the widest line's width, so the box tracks it.
               ? <div ref={measureRef} className={fitBoth ? 'w-max' : fitWidth ? 'h-full w-fit' : minHeight ? 'flex min-h-full w-full flex-col' : 'w-full'}>{body}</div>
               : body}
         </div>

         {/* Per-item chrome only for the sole selection; a multi-selection uses the group
             toolbar (rendered by the canvas) to avoid clutter, keeping only the rings. */}
         {soleSelected && (
            <>
               {/* The action bar renders in the canvas's selection-toolbar overlay (a sibling of the world
                   layer stacked above the board name pill), so it clears that chrome while the item body
                   stays below it. A world-rect wrapper at the box's live rect reproduces the box's positioning
                   frame but stays UPRIGHT (no rotation), so the bar never tilts with a rotated item; the bar's
                   `bottom:100%` anchors to the item's top edge, lifted by `extraBottom` above the rotated top.
                   The wrapper is inert (the bar re-arms pointer events) so it never shadows the item beneath. */}
               {toolbarOverlay &&
                  createPortal(
                     <div
                        className="pointer-events-none absolute"
                        style={{ left: rect.x, top: rect.y, width: boxWidth, height: boxHeight }}
                     >
                        <BoardItemToolbar
                           zoom={zoom}
                           clampDown={toolbarClamp}
                           clampX={toolbarClampX}
                           measureRef={toolbarMeasureRef}
                           // Lifts above obstructions the upright bar would otherwise overlap: an expanded
                           // zone's title bar, or (for a rotated item) the extra height the rotation adds, so
                           // the bar hugs the rotated item's visual top instead of tilting with it. A zone is
                           // never rotatable, so the two never combine.
                           extraBottom={(zoneContent && !isCollapsedZone ? zoneTitleBarHeight(zoneContent) + 4 : 0) + (isRotatable && rotation ? rotatedTopExtra(boxWidth, boxHeight, rotation) : 0)}
                           onMoveStart={(event) => onMoveStart(item.id, event)}
                           onConnectStart={(event) => onConnectStart(item.id, event)}
                           onBringToFront={() => onBringToFront(item.id)}
                           onSendToBack={() => onSendToBack(item.id)}
                           onDelete={() => onDelete(item.id)}
                           tagEntityId={item.id}
                           rotatable={isRotatable}
                           rotation={rotation}
                           onRotate={(deg) => onRotate(item.id, deg)}
                           slotRef={setToolbarSlot}
                        />
                     </div>,
                     toolbarOverlay,
                  )}

               {/* Bottom-left rotate handle: a CIRCLE (vs the square resize grip), shown for every rotatable
                   kind. The free bottom-left corner keeps it clear of the top toolbar and the bottom-right
                   resize grip. It lives inside the transformed frame, so it swings with the box like a
                   design-tool rotate handle. Text + drawing have no resize grip but still get this. */}
               {isRotatable && (
                  <div
                     onPointerDown={rotate.onPointerDown}
                     onPointerMove={rotate.onPointerMove}
                     onPointerUp={rotate.onPointerUp}
                     title={t('BoardView.rotateItem')}
                     aria-label={t('BoardView.rotateItem')}
                     className="pointer-events-auto absolute bottom-0 left-0 -translate-x-1/2 translate-y-1/2 rounded-full border border-background bg-primary"
                     style={{ width: gripSize, height: gripSize, cursor: 'grab' }}
                  />
               )}

               {/* Single bottom-right resize grip, counter-scaled to a constant on-screen size. It stays on
                   the box (not the overlay); a zone's box is click-through, so re-arm pointer events here.
                   A collapsed zone is bar-sized (expand to resize) and a fixed card/tracker/character embed
                   has no grip; a pin (aspect-locked) and a windowed note tile keep it. */}
               {!isCollapsedZone && (!isEmbed || isResizableEmbed) && (
                  <div className={cn(isZone && 'pointer-events-auto')}>
                     <div
                        onPointerDown={handleResizePointerDown}
                        onPointerMove={handleResizePointerMove}
                        onPointerUp={handleResizePointerUp}
                        className="absolute bottom-0 right-0 translate-x-1/2 translate-y-1/2 rounded-sm border border-background bg-primary"
                        style={{ width: gripSize, height: gripSize, cursor: 'nwse-resize' }}
                     />
                  </div>
               )}
            </>
         )}
      </div>
   );
});
