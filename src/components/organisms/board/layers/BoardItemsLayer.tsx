// -- React Imports --
import { useState, type PointerEvent as ReactPointerEvent } from 'react';

// -- Utils Imports --
import { zoneContentMinSize } from '@/lib/board/zoneMembership';
import { connectionsZIndex, groupToolbarZIndex, itemZIndex } from '@/lib/board/boardLayering';
import { toolbarClampDown, toolbarClampX } from '@/lib/board/boardCoordinates';
import { isRotatableKind, rotatedTopExtra } from '@/lib/board/boardRotation';
import { PORTAL_MIN_SIZE } from '@/lib/board/portalSizing';

// -- Custom Hooks --
import { useToolbarMetrics } from '@/hooks/board/useToolbarMetrics';

// -- Component Imports --
import { BoardItemBox } from '../BoardItemBox';
import { BoardConnectionsLayer } from '../BoardConnectionsLayer';
import { BoardGroupToolbar } from '../BoardGroupToolbar';
import { BoardStrokeStyleToolbarSlot } from './BoardStrokeStyleToolbarSlot';
import { BoardTransformOverlay } from '../BoardTransformOverlay';
import { StrokeShape } from '@/components/molecules/drawing/StrokeShape';
import { zoneTitleBarHeight } from '@/lib/board/zoneHeader';
import { SnapOverlay } from './SnapOverlay';

// -- Type Imports --
import type { BoardState } from '@/lib/stores/boardStore';
import type { ActiveTool, BoardItem, BrushKind, Viewport } from '@/lib/types/board';
import type { AlignEdge, DistributeAxis } from '@/lib/board/boardAlign';
import { buildConnectionContent, type Point } from '@/lib/board/boardConnections';
import type { WorldRect } from '@/lib/drawing/strokeGeometry';
import type { Mat } from '@/lib/drawing/strokeTransform';
import type { StrokeStyleFold, StrokeStylePatch } from '@/lib/drawing/strokeStyle';
import type { StrokeStructureOp } from '@/lib/drawing/strokeStructure';
import type { DistanceBadge, GuideSegment, Rect as SnapRect } from '@/lib/board/boardSnapping';

interface BoardItemsLayerProps {
   viewport: Viewport;
   /** The clip's screen width, so a floating toolbar can be held inside its left/right edges. */
   clipWidth: number;
   clipHeight: number;
   items: Record<string, BoardItem>;
   /** Paint order: non-zone items first, then zones - each rendered by the same single pass. */
   nonZoneItems: BoardItem[];
   zoneItems: BoardItem[];
   connectionItems: BoardItem[];
   collapsedZoneIds: ReadonlySet<string>;
   selectedIds: Set<string>;
   soleSelectedId: string | null;
   editingId: string | null;
   /** Board tag filter: item ids carrying a hidden tag; empty when the filter is inactive. */
   excludedIds: ReadonlySet<string>;
   /** How an excluded item renders: faded-but-interactive (dim) or removed (hide). */
   tagFilterMode: 'dim' | 'hide';
   /** The item's index in stored-z order, feeding the disjoint z-index bands. */
   layerRank: Map<string, number>;
   layerCount: number;
   moveDeltaFor: (id: string) => { x: number; y: number } | null;
   interacting: boolean;
   groupBbox: { x: number; y: number; width: number; height: number } | null;
   groupDrag: { ids: Set<string>; delta: { x: number; y: number } } | null;
   /** Alignment guides and equal-spacing badges for the in-progress Shift-held move (empty otherwise). */
   snapGuides: GuideSegment[];
   snapBadges: DistanceBadge[];
   /** The other items' rects (connections excluded) for a Shift-held resize snap; a box captures them at start. */
   resizeSnapTargetsFor: (excludeId: string) => SnapRect[];
   /** Feeds a box's live resize-snap guides into the shared move-snap overlay. */
   onResizeSnapGuides: (guides: GuideSegment[], badges: DistanceBadge[]) => void;
   connectPreview: { fromId: string; cursor: Point } | null;
   penPreview: number[] | null;
   polygonPreview: number[] | null;
   /** The Transform tool's live selection + previews (null off the tool): the selected layer, its selected
    *  stroke ids, the in-flight local transform matrix, and the world-space marquee rect. */
   transform: { layer: BoardItem | null; strokeIds: ReadonlySet<string>; preview: Mat | null; marquee: WorldRect | null } | null;
   /** The Transform tool's style toolbar: the selection's world bbox (its anchor) + folded style; null when hidden. */
   strokeStyleToolbar: { bbox: { x: number; y: number; width: number; height: number }; fold: StrokeStyleFold } | null;
   onPreviewStrokeStyle: (patch: StrokeStylePatch) => void;
   onCommitStrokeStyle: (patch: StrokeStylePatch) => void;
   onFlipStrokes: (axis: 'x' | 'y') => void;
   onStrokeStructure: (op: StrokeStructureOp) => void;
   penSettings: { brush: BrushKind; color: string | null; width: number; shapeBase: 'circle' | 'square'; shapeFilled: boolean };
   activeTool: ActiveTool;
   focusLayer: BoardItem | undefined;
   hoveredItem: BoardItem | undefined;
   actions: BoardState['actions'];
   handleItemPointerDown: (id: string, event: ReactPointerEvent) => void;
   handleItemDoubleClick: (id: string) => void;
   handleMoveStart: (id: string, event: ReactPointerEvent, options?: { onClickNoMove?: () => void }) => void;
   handleDelete: (id: string) => void;
   handleConnectStart: (id: string, event: ReactPointerEvent) => void;
   handleRequestEditPortal: (itemId: string, screen: { x: number; y: number }) => void;
   handleRequestRelinkPortal: (itemId: string, screen: { x: number; y: number }) => void;
   handleDuplicateSelection: () => Promise<void>;
   handleDeleteSelection: () => void;
   /** Non-connection selected count: the group toolbar disables its distribute buttons under 3. */
   alignableCount: number;
   onAlign: (edge: AlignEdge) => void;
   onDistribute: (axis: DistributeAxis) => void;
}

/*
 * The board's world-transform layer: one translate+scale div mapping world coords to screen. Holds every
 * non-connection item in ONE stable pass (selection raises an item via its z-index band, never a DOM
 * re-order, so its React instance is preserved - no remount), the connection overlay, and the pen /
 * polygon / focus / hover previews. The pending-erase and drawing-focus contexts wrap this layer from the
 * parent.
 *
 * A second sibling div with the IDENTICAL transform sits at a higher stacking layer as the selection-toolbar
 * overlay: the sole-item and multi-select group bars render there so they clear the board name pill (which
 * tops the world layer), while the item boxes stay below it. Same transform means no screen-space math shifts.
 */
export function BoardItemsLayer({
   viewport,
   clipWidth,
   clipHeight,
   items,
   nonZoneItems,
   zoneItems,
   connectionItems,
   collapsedZoneIds,
   selectedIds,
   soleSelectedId,
   editingId,
   excludedIds,
   tagFilterMode,
   layerRank,
   layerCount,
   moveDeltaFor,
   interacting,
   groupBbox,
   groupDrag,
   snapGuides,
   snapBadges,
   resizeSnapTargetsFor,
   onResizeSnapGuides,
   connectPreview,
   penPreview,
   polygonPreview,
   transform,
   strokeStyleToolbar,
   onPreviewStrokeStyle,
   onCommitStrokeStyle,
   onFlipStrokes,
   onStrokeStructure,
   penSettings,
   activeTool,
   focusLayer,
   hoveredItem,
   actions,
   handleItemPointerDown,
   handleItemDoubleClick,
   handleMoveStart,
   handleDelete,
   handleConnectStart,
   handleRequestEditPortal,
   handleRequestRelinkPortal,
   handleDuplicateSelection,
   handleDeleteSelection,
   alignableCount,
   onAlign,
   onDistribute,
}: BoardItemsLayerProps) {
   // Each floating bar measures itself for the sideways clamp: its width varies with its own contents (the
   // per-kind action slot), so no constant can stand in for it. Both reads come off a ResizeObserver, so a
   // pan costs arithmetic only. The clamps stay undefined until a bar is actually off an edge, keeping the
   // memoized boxes out of a pan re-render.
   const itemToolbar = useToolbarMetrics();
   const groupToolbar = useToolbarMetrics();

   // The selection-toolbar overlay node, state-backed so a box re-renders to portal its bar in once it
   // mounts. It stays stable after mount (the div never unmounts), so a pan never churns the boxes.
   const [toolbarOverlay, setToolbarOverlay] = useState<HTMLDivElement | null>(null);

   /**
    * The off-top clamp for the sole-selected item's toolbar; undefined for every other item, since only the
    * toolbar-bearing sole selection needs measuring. `item.y` is the stored top, so the live move delta is
    * added here (the group bbox already carries its own).
    */
   const toolbarClampFor = (item: BoardItem): number | undefined => {
      if (item.id !== soleSelectedId) return undefined;
      // The bar is lifted above the item top by a zone's title bar and a rotated item's corner (matching the
      // box's `extraBottom`), so clamp against that lifted top - else a zone's bar clamps by its frame top and
      // lands under the tab strip.
      const zoneLift = item.content.kind === 'zone' && !item.content.collapsed ? zoneTitleBarHeight(item.content) + 4 : 0;
      const rotExtra = item.rotation && isRotatableKind(item.kind) ? rotatedTopExtra(item.width, item.height, item.rotation) : 0;
      return toolbarClampDown(item.y + (moveDeltaFor(item.id)?.y ?? 0) - zoneLift - rotExtra, viewport, clipHeight);
   };

   /**
    * The off-edge clamp for that same toolbar. The bar centres on the box, so its anchor is the box's left
    * edge plus the measured half-width - which the browser resolved against the width the box actually
    * RENDERS at (a collapsed zone's bar, an expanded card's sheet), not the stored width.
    */
   const toolbarClampXFor = (item: BoardItem): number | undefined => {
      if (item.id !== soleSelectedId) return undefined;
      const anchor = item.x + (moveDeltaFor(item.id)?.x ?? 0) + itemToolbar.metrics.anchorOffset;
      return toolbarClampX(anchor, itemToolbar.metrics.screenWidth, 'center', clipWidth, viewport);
   };

   /** Renders one item box. Shared by the non-zone and zone passes; a zone paints its own tinted frame inline. */
   const renderBox = (item: BoardItem) => {
      // A zone carries its member count (collapsed-bar badge) and a resize floor (the extent of its
      // members), so it can't be dragged smaller than it encloses; other kinds floor at MIN_ITEM_SIZE.
      const members = item.kind === 'zone' ? Object.values(items).filter((other) => other.zoneId === item.id) : null;
      // Board tag filter: an item carrying a hidden tag fades (dim) or drops out (hide).
      const excluded = excludedIds.has(item.id);
      return (
         <BoardItemBox
            key={item.id}
            item={item}
            isSelected={selectedIds.has(item.id)}
            dimmed={excluded && tagFilterMode === 'dim'}
            filteredOut={excluded && tagFilterMode === 'hide'}
            soleSelected={item.id === soleSelectedId}
            isEditing={item.id === editingId}
            toolbarClamp={toolbarClampFor(item)}
            toolbarClampX={toolbarClampXFor(item)}
            toolbarMeasureRef={itemToolbar.measureRef}
            toolbarOverlay={toolbarOverlay}
            zIndex={itemZIndex(layerRank.get(item.id) ?? 0, selectedIds.has(item.id), layerCount, item.kind === 'zone')}
            memberCount={members?.length}
            resizeMin={members ? zoneContentMinSize(item, members) : item.kind === 'portal' ? PORTAL_MIN_SIZE : undefined}
            resizeSnapTargetsFor={resizeSnapTargetsFor}
            onResizeSnapGuides={onResizeSnapGuides}
            zoom={viewport.zoom}
            moveDelta={moveDeltaFor(item.id)}
            interacting={interacting}
            onSelect={actions.selectItem}
            onItemPointerDown={handleItemPointerDown}
            onDeepAction={handleItemDoubleClick}
            onMoveStart={handleMoveStart}
            onResize={actions.resizeItem}
            onRotate={actions.rotateItem}
            onSyncSize={actions.syncItemSize}
            onUpdateContent={actions.updateItemContent}
            onCacheLastKnown={actions.cacheReferenceLastKnown}
            onAdoptSource={actions.adoptItemDrawerSource}
            onBringToFront={actions.bringToFront}
            onSendToBack={actions.sendToBack}
            onDelete={handleDelete}
            onConnectStart={handleConnectStart}
            onRequestEditPortal={handleRequestEditPortal}
            onRequestRelinkPortal={handleRequestRelinkPortal}
            onCachePortalName={actions.cachePortalLastKnown}
         />
      );
   };

   // Both layers share this transform: the world div (items + previews) and the selection-toolbar overlay
   // use the IDENTICAL translate+scale, so a world coord maps to the same screen point in each - the bars
   // land exactly where they would in the world layer, just in a higher stacking layer.
   const worldTransform = { transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`, transformOrigin: '0 0' } as const;

   // World layer: a single transform maps world coords to screen.
   return (
      <>
      <div className="absolute left-0 top-0" style={worldTransform}>
         {/* All non-connection items in ONE pass (never split by selection - no remount). Each box
             carries its z-index band: unselected below the connection layer, selected above it. A
             zone's tinted frame paints inline at the zone's band, behind its own members. */}
         {nonZoneItems.map(renderBox)}
         {zoneItems.map(renderBox)}

         {/* Connections: the lines, labels, and selected-line toolbar all sit in the connections band
             (z N+1), above unselected items and below a selected one; each endpoint is pre-clipped to its
             item's outline. Highlighted only when it is the sole selection (groups are about spatial items). */}
         <BoardConnectionsLayer
            items={items}
            connections={connectionItems}
            selectedId={soleSelectedId}
            zoom={viewport.zoom}
            moving={groupDrag}
            collapsedZoneIds={collapsedZoneIds}
            connectPreview={connectPreview}
            zIndex={connectionsZIndex(layerCount)}
            onSelect={(id) => actions.selectItem(id, false)}
            onUpdateStyle={(id, style) => void actions.updateItemContent(id, buildConnectionContent(items[id], style))}
            onDelete={handleDelete}
         />

         {/* Alignment guides and equal-spacing badges for a Shift-held move: bounded world-space lines at the
             aligned edge/center coords plus gap measures. Inert; counter-scaled to a constant on-screen
             weight; theme accent, tops the layer. */}
         <SnapOverlay guides={snapGuides} badges={snapBadges} zoom={viewport.zoom} zIndex={groupToolbarZIndex(layerCount)} />


         {/* In-flight pen stroke: painted in the WORLD layer (its points are world coords), so it tracks
             the cursor under pan/zoom while the overlay captures in screen. Tops the layer so it draws
             over the items; inert, and gone the instant the stroke commits. */}
         {penPreview && (
            <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1" style={{ zIndex: groupToolbarZIndex(layerCount) }} aria-hidden>
               {/* Same paint path as the committed stroke: geometric for a shape gesture, freehand otherwise. */}
               <StrokeShape stroke={{ brush: penSettings.brush, color: penSettings.color, width: penSettings.width, points: penPreview, shape: activeTool === 'line' ? 'line' : activeTool === 'regularPolygon' ? 'polygon' : activeTool === 'shape' ? (penSettings.shapeBase === 'circle' ? 'ellipse' : 'rect') : undefined, filled: activeTool === 'shape' || activeTool === 'regularPolygon' ? penSettings.shapeFilled : undefined }} />
            </svg>
         )}

         {/* In-progress freeform polygon: the committed vertices plus a rubber band to the cursor, painted
             OPEN and geometric in the active brush (it only closes once committed). Same inert world-layer
             overlay as the pen preview. */}
         {polygonPreview && (
            <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1" style={{ zIndex: groupToolbarZIndex(layerCount) }} aria-hidden>
               <StrokeShape stroke={{ brush: penSettings.brush, color: penSettings.color, width: penSettings.width, points: polygonPreview, shape: 'line' }} />
            </svg>
         )}

         {/* Active drawing-layer cue: a dashed accent outline around the layer the next stroke appends to,
             shown only while a drawing gesture is armed. Dashed (not the solid selection ring), so it reads
             as "the active layer" rather than a selected element. Inert; theme tokens only. */}
         {focusLayer && (
            <div
               className="pointer-events-none absolute rounded-sm border-dashed border-primary/70"
               style={{
                  left: focusLayer.x + (moveDeltaFor(focusLayer.id)?.x ?? 0),
                  top: focusLayer.y + (moveDeltaFor(focusLayer.id)?.y ?? 0),
                  width: focusLayer.width,
                  height: focusLayer.height,
                  // Counter-scale the dashed stroke so it holds a constant on-screen weight at any zoom.
                  borderWidth: 2 / viewport.zoom,
                  zIndex: groupToolbarZIndex(layerCount),
               }}
            />
         )}

         {/* Layers-panel hover cue: a soft outline around the element a panel row is hovering, so probing
             the list points it out on the board. Inert; theme tokens only; hidden once the item is selected. */}
         {hoveredItem && hoveredItem.kind !== 'connection' && !selectedIds.has(hoveredItem.id) && (
            <div
               className="pointer-events-none absolute rounded-sm border border-primary/50"
               style={{
                  left: hoveredItem.x + (moveDeltaFor(hoveredItem.id)?.x ?? 0),
                  top: hoveredItem.y + (moveDeltaFor(hoveredItem.id)?.y ?? 0),
                  width: hoveredItem.width,
                  height: hoveredItem.height,
                  borderWidth: 2 / viewport.zoom,
                  zIndex: groupToolbarZIndex(layerCount),
               }}
            />
         )}

         {/* Transform tool: the stroke-selection overlay (per-stroke outlines + tight bbox in the layer's local
             frame) and the marquee. Only present while the tool is active; renders nothing when idle. */}
         {transform && (
            <BoardTransformOverlay
               layer={transform.layer}
               strokeIds={transform.strokeIds}
               preview={transform.preview}
               marquee={transform.marquee}
               zoom={viewport.zoom}
               layerCount={layerCount}
            />
         )}
      </div>

      {/* Selection-toolbar overlay: a sibling of the world layer with the SAME transform but a higher
          stacking layer (z 45, above the z-40 board name pill, below the z-50 popovers), so a selected
          item's bar floats above the pill while every item box stays below it. Inert, so an empty region
          never steals a pointer from the item beneath; each bar re-arms pointer events on itself. Both bar
          sets live here: the group bar's wrapper below, and each sole-selected item's bar portaled in from
          its box. */}
      <div ref={setToolbarOverlay} className="pointer-events-none absolute left-0 top-0" style={{ ...worldTransform, zIndex: 45 }}>
         {/* Group toolbar over the multi-selection's bounding box (per-item bars suppressed). The anchor
             spans the whole bbox and stays inert, so a press inside it still reaches the item under it (the
             bar itself re-arms pointer events); the bbox already carries the live move delta. */}
         {groupBbox && (
            <div className="pointer-events-none absolute" style={{ left: groupBbox.x, top: groupBbox.y, width: groupBbox.width, height: groupBbox.height, zIndex: groupToolbarZIndex(layerCount) }}>
               <BoardGroupToolbar
                  zoom={viewport.zoom}
                  clampDown={toolbarClampDown(groupBbox.y, viewport, clipHeight)}
                  clampX={toolbarClampX(groupBbox.x + groupToolbar.metrics.anchorOffset, groupToolbar.metrics.screenWidth, 'left', clipWidth, viewport)}
                  measureRef={groupToolbar.measureRef}
                  onMoveStart={(event) => {
                     const anchor = [...selectedIds][0];
                     if (anchor) handleMoveStart(anchor, event);
                  }}
                  onDuplicate={() => void handleDuplicateSelection()}
                  onDelete={handleDeleteSelection}
                  alignableCount={alignableCount}
                  onAlign={onAlign}
                  onDistribute={onDistribute}
               />
            </div>
         )}

         {/* Transform style toolbar over the stroke selection's world bbox: recolor / width / brush / fill / flip. */}
         {strokeStyleToolbar && (
            <BoardStrokeStyleToolbarSlot toolbar={strokeStyleToolbar} viewport={viewport} clipWidth={clipWidth} clipHeight={clipHeight} layerCount={layerCount} onPreviewStyle={onPreviewStrokeStyle} onCommitStyle={onCommitStrokeStyle} onFlip={onFlipStrokes} onStructure={onStrokeStructure} />
         )}
      </div>
      </>
   );
}
