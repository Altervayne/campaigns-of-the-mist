// -- React Imports --
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { useReducedMotion } from 'framer-motion';

// -- Component Imports --
import { MapTiles } from './MapTiles';
import { MapRegionShapes } from './MapRegionShapes';
import { MapRegionChrome } from './MapRegionChrome';
import { MapRegionOpFlow } from './MapRegionOpFlow';
import { MapRegionGizmo } from './MapRegionGizmo';
import { MapRegionPathTangentHandles } from './MapRegionPathTangentHandles';
import { MapRegionPathVertexHandles } from './MapRegionPathVertexHandles';
import { MapRegionContextMenu } from './MapRegionContextMenu';
import { MapPinsLayer } from './MapPinsLayer';
import { MapPathsLayer } from './MapPathsLayer';
import { MapMeasurementsLayer } from './MapMeasurementsLayer';
import { MapMinimap } from './MapMinimap';
import { MapPoiWindow } from './MapPoiWindow';
import { MapRegionWindow } from './MapRegionWindow';
import { MapSelectionToolbar } from './MapSelectionToolbar';
import { MapMeasureDrawLayer } from './MapMeasureDrawLayer';
import { MapPathDrawLayer } from './MapPathDrawLayer';
import { MapRegionPolyDrawLayer } from './MapRegionPolyDrawLayer';
import { MapSnapIndicator } from './MapSnapIndicator';
import { CalibratePopover } from './CalibratePopover';
import { MistSpinner } from '@/components/molecules/MistSpinner';

// -- Hook Imports --
import { useMapCamera } from './useMapCamera';
import { useMapBaseTexture } from './useMapBaseTexture';
import { useMapRegionDraw } from './useMapRegionDraw';
import { useMapRegionPolyDraw } from './useMapRegionPolyDraw';
import { useMapPoiPlace } from './useMapPoiPlace';
import { useMapCalibrate } from './useMapCalibrate';
import { useMapMeasureDraw } from './useMapMeasureDraw';
import { useMapPathDraw } from './useMapPathDraw';
import { useMapSnap } from './useMapSnap';
import { useMapTagMembership } from './useMapTagMembership';
import { useBoardPanKeys } from '@/hooks/board/useBoardPanKeys';

// -- Constant Imports --
import { RIGHT_PAN_THRESHOLD } from '@/components/organisms/board/boardCanvasConstants';

// -- Geometry Imports --
import { regionWorldAABB } from '@/lib/maps/regionGeometry';
import { pathRegionFromWorldPoints, polygonRegionFromWorldPoints } from '@/lib/maps/regionAuthoring';
import { unitsPerPxFromSegment } from '@/lib/maps/mapScale';
import { chromeScaleFor } from '@/lib/maps/chromeScale';
import { resolveMapKeyAction } from '@/lib/maps/mapKeyBindings';

// -- Store Imports --
import { useMapStore, useMapActions, useMapEditable } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { isElementWindowTarget } from '@/lib/elementWindow/elementWindowDom';
import { MAP_FROST, MAP_OVERLAY_CASING, MAP_OVERLAY_CASING_WIDTH, MAP_OVERLAY_CORE, MAP_OVERLAY_CORE_WIDTH } from './mapChrome';

// -- Type Imports --
import type { MapNode, MapPoi, MapRegion } from '@/lib/types/map';

/*
 * Base z-index for the place detail windows; each window adds its open-set index on top, so the front-most
 * (last) sits highest. The whole band stays below the map's spawned menus / tooltips / popovers (z-50), which
 * portal above any window, and above the map's screen chrome (toolbar / snap indicator, z-30).
 */
const MAP_WINDOW_Z_BASE = 40;

/** Content reveal / spinner cross-fade once the base texture is decoded. Short enough to read as a settle, not an effect. */
const REVEAL_MS = 260;

/*
 * The map render surface: a CSS-transform world layer zoomed to the cursor by wheel. The base texture sits
 * at world (0,0) sized to the SOURCE dimensions - the whole source `<img>` for a common-case map, or the
 * overview stretched up (with full-res tiles) for an oversized one. Regions render as SVG shapes INSIDE the
 * world layer (exact-shape enter hit) with UPRIGHT HTML chrome projected over it; POIs render as screen-space
 * markers, with a draggable detail window. Panning rides EVERY tool via a capture layer (right/middle/Space-Alt
 * drag), so the active tool only decides the left-button gesture: select/move, draw a region, drop a POI, stamp
 * a quick-pin, pick a calibration segment, or measure a distance. `max-w-none` keeps the image from being
 * clamped inside the zero-size transform container.
 */

export function MapImageLayer({ map, suppressReveal = false }: { map: MapNode; suppressReveal?: boolean }) {
   const { t } = useTranslation();
   const surfaceRef = useRef<HTMLDivElement>(null);
   const dims = map.dims!; // rendered only when an image (and thus dims) is present
   const { viewport, beginPan, isPanning, onWheel } = useMapCamera(surfaceRef, map.id, dims, map.viewport);
   // The base texture, plus a `ready` flag that flips only once it is DECODED: the spinner holds over the world
   // layer until the image can actually paint, then the content cross-fades in as the spinner fades out.
   const { url: baseUrl, ready: baseReady } = useMapBaseTexture(map);
   const reduceMotion = useReducedMotion() ?? false;
   // Lift the incoming decode state to the store so the level cross-fade cover knows when to dissolve.
   const { setTextureReady } = useMapActions();
   useEffect(() => { setTextureReady(baseReady); }, [baseReady, setTextureReady]);
   // The spinner holds until decode, then fades out and unmounts on its own transition-end (unmounting stops its
   // animation + status role). Under reduced motion it drops the instant the content is ready, with no fade.
   const [spinnerFaded, setSpinnerFaded] = useState(false);
   // During a level transition the cross-fade cover owns the single fade: hold no spinner and snap content to
   // final on decode, so the reveal fade and the dissolve never stack into a flash.
   const showSpinner = suppressReveal ? false : !baseReady || (!reduceMotion && !spinnerFaded);
   // Content is hidden until decode; then it eases in (or snaps, under reduced motion / a transition). No layout
   // shift: the world layer occupies the surface whether or not it is painted yet.
   const revealStyle = suppressReveal || reduceMotion
      ? { opacity: baseReady ? 1 : 0 }
      : { opacity: baseReady ? 1 : 0, transition: `opacity ${REVEAL_MS}ms ease-out` };
   // Space and Alt each arm a pan while held (cleared on blur); the Space ref twin is read live by the capture handler.
   const { spaceHeld, spaceHeldRef, altHeld } = useBoardPanKeys();

   const tool = useMapStore((state) => state.tool);
   const editable = useMapEditable();
   const regionKind = useMapStore((state) => state.regionKind);
   const regions = useMapStore((state) => state.regions);
   const pins = useMapStore((state) => state.pins);
   const selectedRegionId = useMapStore((state) => state.selectedRegionId);
   const brokenLinkRegionIds = useMapStore((state) => state.brokenLinkRegionIds);
   const selectedPinId = useMapStore((state) => state.selectedPinId);
   const selectedPathId = useMapStore((state) => state.selectedPathId);
   const selectedMeasurementId = useMapStore((state) => state.selectedMeasurementId);
   const openPlaces = useMapStore((state) => state.openPlaces);
   const activeColor = useMapStore((state) => state.activeColor);
   const measureKind = useMapStore((state) => state.measureKind);
   const revision = useMapStore((state) => state.revision);
   const { enterRegion, openRegion, createRegion, createRegionShape, placePoi, stampQuickPin, selectRegion, clearSelection, deleteRegion, setScale, setTool, moveRegion, addPath, addMeasurement, focusPlace } = useMapActions();
   // The legend tag filter, resolved once for the surface: which places are excluded, and how they render.
   const { excludedPlaceIds, filterMode: tagFilterMode } = useMapTagMembership();
   // One snap controller shared by the create tools (mutually exclusive): its target set is (re)built at arm.
   const createSnap = useMapSnap();
   // The click-authored kinds share the freeform gesture: a straight polygon or a closed bezier curve.
   const regionKindFreeform = tool === 'region' && (regionKind === 'polygon' || regionKind === 'path');
   const regionDraw = useMapRegionDraw(surfaceRef, viewport, dims, (bounds) => void createRegion(bounds), createSnap);
   // A closed ring becomes the armed kind: normalize the drawn world vertices to a polygon or a (curved) path shape.
   const handleCloseRegionPoly = useCallback((points: { x: number; y: number }[]) => {
      const built = regionKind === 'path' ? pathRegionFromWorldPoints(points) : polygonRegionFromWorldPoints(points);
      if (built) void createRegionShape(built.shape, built.transform);
   }, [createRegionShape, regionKind]);
   const regionPolyDraw = useMapRegionPolyDraw(surfaceRef, viewport, regionKindFreeform, handleCloseRegionPoly, createSnap);
   const finishRegionPoly = regionPolyDraw.finish; // read by the right-click finalize in the capture handler
   const poiPlace = useMapPoiPlace(surfaceRef, viewport, dims, (x, y) => void placePoi(x, y), createSnap);
   // The quick tool reuses the click-to-place gesture: a click stamps the armed legend type at that world point.
   const quickPlace = useMapPoiPlace(surfaceRef, viewport, dims, (x, y) => void stampQuickPin(x, y), createSnap);
   const calibrate = useMapCalibrate(surfaceRef, viewport, tool === 'calibrate');
   // A finished measurement adopts the armed sub-kind + colour (addMeasurement reads the armed colour itself).
   const handleCommitMeasure = useCallback((points: number[]) => addMeasurement(measureKind, points), [addMeasurement, measureKind]);
   const measureDraw = useMapMeasureDraw(surfaceRef, viewport, tool === 'measure', handleCommitMeasure, createSnap);
   // A finished route adopts the armed colour; addPath persists, selects it, and drops to the select tool.
   const handleCommitPath = useCallback((points: number[]) => addPath(points, { color: activeColor }), [addPath, activeColor]);
   const pathDraw = useMapPathDraw(surfaceRef, viewport, tool === 'path', handleCommitPath, createSnap);
   const finishPath = pathDraw.finish; // read by the right-click finalize in the capture handler

   // Enter a region, seeding the fly-in with the shape's on-screen bounding box (projected from its world AABB).
   const handleEnter = useCallback((region: MapRegion) => {
      const aabb = regionWorldAABB(region);
      enterRegion(region, {
         x: viewport.x + aabb.x * viewport.zoom,
         y: viewport.y + aabb.y * viewport.zoom,
         width: aabb.width * viewport.zoom,
         height: aabb.height * viewport.zoom,
      });
   }, [enterRegion, viewport]);
   const handleOpenRegion = useCallback((region: MapRegion) => openRegion(region.id), [openRegion]);
   // Stable set for the memoized pill chrome (broken-link ids change only when a node's link states are recomputed).
   const brokenIdSet = useMemo(() => new Set(brokenLinkRegionIds), [brokenLinkRegionIds]);
   const handleSelectRegion = useCallback((region: MapRegion) => selectRegion(region.id), [selectRegion]);

   // The region right-click menu (screen coords), or null. A right-DRAG pans and sets `suppressMenuRef` so the
   // contextmenu it trails never opens the menu; only an intentional right-click without a drag opens it.
   const [regionMenu, setRegionMenu] = useState<{ region: MapRegion; x: number; y: number } | null>(null);
   const suppressMenuRef = useRef(false);
   const handleRegionContextMenu = useCallback((region: MapRegion, event: ReactMouseEvent) => {
      event.preventDefault(); // no native menu over a region, whether or not a menu opens
      if (suppressMenuRef.current) return; // a right-drag pan just happened; swallow the trailing contextmenu
      setRegionMenu({ region, x: event.clientX, y: event.clientY });
   }, []);

   // The surface rect (screen coords): tile culling reads its size, the POI window clamps to it. The map
   // surface is fixed in the layout, so a resize is the only thing that moves it.
   const [clipRect, setClipRect] = useState(() => ({ left: 0, top: 0, width: 0, height: 0 }));
   useEffect(() => {
      const el = surfaceRef.current;
      if (!el) return;
      const measure = () => {
         const rect = el.getBoundingClientRect();
         setClipRect({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
   }, []);

   // The create tools snap to the node's existing geometry: build the target set once when a create tool arms
   // (rebuilt on a geometry change via `revision`), and drop it on disarm. A live gesture reuses this frozen
   // set, never rebuilding per pointermove.
   useEffect(() => {
      if (tool !== 'poi' && tool !== 'quick' && tool !== 'measure' && tool !== 'path' && tool !== 'region') return;
      createSnap.begin(null);
      return () => createSnap.end();
   }, [tool, revision, createSnap]);

   const tiled = !!map.tileset && !!map.imageAssetHash;
   // Every authoring gesture is gated by `editable`: the locked View mode disables draw/place/stamp/calibrate/
   // measure/path even if a tool were somehow armed, leaving only select + pan/zoom.
   const drawing = editable && tool === 'region';
   // The region tool splits by kind: box-dragged rect/ellipse/regularPolygon vs click-authored freeform polygon / curve.
   const drawingRegionBox = drawing && regionKind !== 'polygon' && regionKind !== 'path';
   const drawingRegionPoly = drawing && (regionKind === 'polygon' || regionKind === 'path');
   const placing = editable && tool === 'poi';
   const stamping = editable && tool === 'quick';
   const calibrating = editable && tool === 'calibrate';
   const measuring = editable && tool === 'measure';
   const drawingPath = editable && tool === 'path';
   // Select whenever no authoring gesture is active (always, in the locked View mode): a click selects to read.
   const selecting = !drawingRegionBox && !drawingRegionPoly && !placing && !stamping && !calibrating && !measuring && !drawingPath;
   const interactive = selecting; // regions + pins respond to select-tool clicks (reading selection stays in View)
   // One factor sizes every screen-anchored chrome element: the clamped zoom when the node opts in, else 1.
   const chromeScale = chromeScaleFor(map.chromeScalesWithZoom, viewport.zoom);

   // Pan rides EVERY tool from the capture layer: middle-drag and Space/Alt+left pan at once, a right-drag pans
   // past a small threshold. A right-click with no drag does nothing in most tools, but finalizes an in-progress
   // measurement while the measure tool is armed; the native menu is already suppressed on the surface.
   // Captured at the surface root so a pan gesture beats the region/pin handlers and the tool's own gesture below.
   const handleSurfacePointerDownCapture = useCallback((event: ReactPointerEvent) => {
      if (event.button === 1) { event.preventDefault(); event.stopPropagation(); beginPan(event.clientX, event.clientY); return; }
      if (event.button === 0 && (spaceHeldRef.current || event.altKey)) { event.stopPropagation(); beginPan(event.clientX, event.clientY); return; }
      if (event.button !== 2) return;
      event.stopPropagation(); // this gesture owns the right button; no region/pin handler also acts on it
      suppressMenuRef.current = false; // fresh right-press: a plain click opens the region menu (below)
      const startX = event.clientX;
      const startY = event.clientY;
      let panning = false;
      const onMove = (moveEvent: PointerEvent) => {
         if (panning) return;
         if (Math.abs(moveEvent.clientX - startX) < RIGHT_PAN_THRESHOLD && Math.abs(moveEvent.clientY - startY) < RIGHT_PAN_THRESHOLD) return;
         panning = true;
         suppressMenuRef.current = true; // a real right-drag swallows the contextmenu that follows
         setRegionMenu(null); // close any menu the press already opened as the drag takes over
         beginPan(moveEvent.clientX, moveEvent.clientY);
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         // A right-click without a drag finalizes an in-progress route or freeform ring (parity with
         // Enter/dbl-click). The region menu is the select tool's; these tools never open it, and suppress
         // swallows the trailing menu.
         if (!panning && drawingPath) {
            suppressMenuRef.current = true;
            finishPath();
         } else if (!panning && drawingRegionPoly) {
            suppressMenuRef.current = true;
            finishRegionPoly();
         }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   }, [beginPan, spaceHeldRef, drawingPath, finishPath, drawingRegionPoly, finishRegionPoly]);

   // Select tool: a plain left press on EMPTY space clears the selection (a press on a region/pin is consumed
   // there). Pan gestures never reach here - the capture layer owns them.
   const handleSelectPointerDown = useCallback((event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      clearSelection();
   }, [clearSelection]);

   // The tool's left-button gesture (pan gestures ride the capture layer above; wheel-zoom rides the surface):
   // draw-out a region, drop a POI, stamp a quick-pin, pick a calibration segment, or select/deselect.
   const surfaceHandlers = drawingRegionBox
      ? { onPointerDown: regionDraw.onPointerDown, onPointerMove: regionDraw.onPointerMove, onPointerUp: regionDraw.onPointerUp }
      : drawingRegionPoly
      ? { onPointerDown: regionPolyDraw.onPointerDown, onPointerMove: regionPolyDraw.onPointerMove, onPointerUp: regionPolyDraw.onPointerUp, onDoubleClick: regionPolyDraw.onDoubleClick }
      : placing
        ? { onPointerDown: poiPlace.onPointerDown, onPointerMove: poiPlace.onPointerMove, onPointerUp: poiPlace.onPointerUp }
        : stamping
          ? { onPointerDown: quickPlace.onPointerDown, onPointerMove: quickPlace.onPointerMove, onPointerUp: quickPlace.onPointerUp }
          : calibrating
            ? { onPointerDown: calibrate.onPointerDown, onPointerMove: calibrate.onPointerMove, onPointerUp: calibrate.onPointerUp }
            : measuring
              ? { onPointerDown: measureDraw.onPointerDown, onPointerMove: measureDraw.onPointerMove, onPointerUp: measureDraw.onPointerUp }
              : drawingPath
                ? { onPointerDown: pathDraw.onPointerDown, onPointerMove: pathDraw.onPointerMove, onPointerUp: pathDraw.onPointerUp, onDoubleClick: pathDraw.onDoubleClick }
                : { onPointerDown: handleSelectPointerDown };

   // The surface's single keydown handler, registered once so it always sits ahead of the workspace-level Esc
   // listener (a parent effect, so it registers after this child's on mount): single-key tool switching,
   // Enter-to-open on a selection, plus the select-tool edits (Delete removes the active vertex or the whole
   // selection; Esc peels off an active outline vertex, leaving the shape selected). Everything reads live
   // state via getState() so the listener never re-registers and lose its ordering. Ignored while typing.
   useEffect(() => {
      const onKey = (event: KeyboardEvent) => {
         if (isElementWindowTarget(event.target)) return;
         const el = document.activeElement as HTMLElement | null;
         const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
         if (typing) return; // a focused field owns every key, including the shortcuts
         const state = useMapStore.getState();
         const editModeOn = !state.viewLocked;
         const onSelect = !editModeOn || state.tool === 'select'; // View is always the reading select tool
         const modified = event.ctrlKey || event.metaKey || event.altKey;

         // Select-tool keyboard edits (Edit only): the active vertex takes precedence so a delete never nukes
         // the whole route out from under an edit.
         if (onSelect && editModeOn) {
            if (event.key === 'Escape') {
               // Esc deselects an active vertex first (keeping the shape selected), ahead of the workspace-level
               // Esc that would otherwise drop the tool or ascend a level.
               const { selectedRegionId, selectedPathId, activeVertex, actions } = state;
               if (activeVertex && (activeVertex.pathId === selectedPathId || activeVertex.pathId === selectedRegionId)) {
                  event.preventDefault();
                  event.stopImmediatePropagation(); // beat the workspace Esc listener (registered after this child's)
                  actions.setActiveVertex(null);
               }
               return;
            }
            if (event.key === 'Delete' || event.key === 'Backspace') {
               const { selectedPinId, selectedRegionId, selectedPathId, selectedMeasurementId, activeVertex, actions } = state;
               if (activeVertex && activeVertex.pathId === selectedPathId) {
                  event.preventDefault();
                  actions.deletePathVertex(activeVertex.pathId, activeVertex.index);
                  return;
               }
               // A path region's active outline vertex deletes on its own (never nuking the whole region mid-edit).
               if (activeVertex && activeVertex.pathId === selectedRegionId) {
                  event.preventDefault();
                  actions.removeRegionVertex(activeVertex.pathId, activeVertex.index);
                  return;
               }
               if (!selectedPinId && !selectedRegionId && !selectedPathId && !selectedMeasurementId) return;
               event.preventDefault();
               void actions.deleteSelection();
               return;
            }
         }

         // Enter opens the selected element's detail (both modes, select tool only). Quick stamps / paths /
         // measurements have no detail window, so Enter is a no-op there.
         if (event.key === 'Enter' && !modified && state.tool === 'select') {
            const { selectedPinId, selectedRegionId, pins, actions } = state;
            if (selectedPinId) {
               if (pins.find((pin) => pin.id === selectedPinId)?.kind === 'poi') {
                  event.preventDefault();
                  actions.openPoi(selectedPinId);
               }
            } else if (selectedRegionId) {
               event.preventDefault();
               actions.openRegion(selectedRegionId);
            }
            return;
         }

         // Single-key tool switching: authoring keys arm only in Edit; Select + Fit stay live in View. Repeating
         // an active tool's own key cycles its subkind (Region shape, Measure kind) instead of re-arming.
         if (modified) return;
         const action = resolveMapKeyAction(event.key, editModeOn, { tool: state.tool, regionKind: state.regionKind, measureKind: state.measureKind });
         if (!action) return;
         event.preventDefault();
         switch (action.type) {
            case 'fit': state.actions.requestFit(); break;
            case 'assemble': void state.actions.enterAssemble(); break;
            case 'setTool': state.actions.setTool(action.tool); break;
            case 'setRegionKind': state.actions.setRegionKind(action.kind); break;
            case 'setMeasureKind': state.actions.setMeasureKind(action.kind); break;
         }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
   }, []);

   // The selected region gets the transform gizmo + outline handles, but only in Edit's select tool (View
   // reads a selection without any authoring affordance).
   const selectedRegion = interactive && editable && selectedRegionId ? regions.find((region) => region.id === selectedRegionId) : undefined;

   // Project a world (level-0) point into the surface's screen space (matches the world layer's transform).
   const toScreen = (wx: number, wy: number) => ({ x: viewport.x + wx * viewport.zoom, y: viewport.y + wy * viewport.zoom });
   // The region box-draw preview rectangle (screen coords), from the drag's snapped world corners.
   const regionBox = drawingRegionBox && regionDraw.start && regionDraw.cursor
      ? (() => {
           const a = toScreen(regionDraw.start.x, regionDraw.start.y);
           const b = toScreen(regionDraw.cursor.x, regionDraw.cursor.y);
           return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
        })()
      : null;
   // The calibration segment being drawn: A fixed, B is the frozen pending end or the live cursor.
   const calA = calibrate.first;
   const calB = calibrate.pending ? { x: calibrate.pending.bx, y: calibrate.pending.by } : calibrate.cursor;
   const calScreenA = calA ? toScreen(calA.x, calA.y) : null;
   const calScreenB = calB ? toScreen(calB.x, calB.y) : null;

   // Commit a calibration: derive units-per-px from the drawn segment + real length, persist, drop to pan.
   const handleCalibrateConfirm = (realLength: number, unit: string) => {
      const segment = calibrate.pending;
      if (!segment) return;
      const unitsPerPx = unitsPerPxFromSegment(segment, realLength);
      calibrate.reset();
      setTool('select');
      if (unitsPerPx !== null) void setScale(map.id, { unitsPerPx, unit, segment });
   };
   // Popover near the drawn segment's midpoint, clamped inside the surface.
   const calPopoverStyle = calibrate.pending && calScreenA && calScreenB
      ? {
           left: Math.max(8, Math.min(clipRect.width - 232, (calScreenA.x + calScreenB.x) / 2 - 112)),
           top: Math.max(8, Math.min(clipRect.height - 8, (calScreenA.y + calScreenB.y) / 2 + 14)),
        }
      : null;

   return (
      <div className="absolute inset-0 overflow-hidden bg-muted/30">
         <div
            ref={surfaceRef}
            // Cursor: grabbing while a pan drags, the open hand while a pan modifier (Space/Alt) is held, the
            // crosshair for a creation/calibrate tool, else the plain arrow of the select tool.
            className={cn('absolute inset-0 touch-none select-none', isPanning ? 'cursor-grabbing' : spaceHeld || altHeld ? 'cursor-grab' : drawing || placing || stamping || calibrating || measuring || drawingPath ? 'cursor-crosshair' : 'cursor-default')}
            // The capture layer owns every pan gesture (right/middle/Space-Alt), even over a region/pin.
            onPointerDownCapture={handleSurfacePointerDownCapture}
            onWheel={onWheel}
            // Suppress the browser's native image-drag and the right-click menu so a drag never starts a ghost
            // image and a right-drag pan never pops a context menu over the map.
            onDragStart={(event) => event.preventDefault()}
            onContextMenu={(event) => event.preventDefault()}
            {...surfaceHandlers}
         >
            {baseUrl ? (
               <div
                  className="absolute left-0 top-0 origin-top-left"
                  style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`, willChange: 'transform', ...revealStyle }}
               >
                  {/* Base texture: the whole source (single) or the overview stretched to source size (tiled). */}
                  <img
                     src={baseUrl}
                     alt={map.name}
                     draggable={false}
                     className="pointer-events-none absolute left-0 top-0 max-w-none select-none"
                     style={{ width: dims.width, height: dims.height }}
                  />
                  {tiled ? (
                     <MapTiles
                        map={map as MapNode & { dims: NonNullable<MapNode['dims']>; tileset: NonNullable<MapNode['tileset']>; imageAssetHash: string }}
                        viewport={viewport}
                        clip={clipRect}
                     />
                  ) : null}

                  {/* Region shapes (SVG, in the world layer): in the select tool a click selects, a drag moves,
                      a double-click opens the detail window, a right-click opens the context menu. Inert while
                      a creation/calibrate tool is armed. */}
                  <MapRegionShapes regions={regions} dims={dims} zoom={viewport.zoom} interactive={interactive} editable={editable} selectedId={selectedRegionId} excludedPlaceIds={excludedPlaceIds} filterMode={tagFilterMode} onSelect={handleSelectRegion} onOpenDetails={handleOpenRegion} onContextMenu={handleRegionContextMenu} onMove={moveRegion} />
               </div>
            ) : null}

            {/* Spinner held over the surface until the base texture is decoded, then faded out as the content
                reveals - no blank frame between spinner-gone and image-shown. */}
            {showSpinner ? (
               <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center text-muted-foreground"
                  style={reduceMotion ? undefined : { opacity: baseReady ? 0 : 1, transition: `opacity ${REVEAL_MS}ms ease-out` }}
                  onTransitionEnd={(event) => { if (baseReady && event.propertyName === 'opacity') setSpinnerFaded(true); }}
               >
                  <MistSpinner variant="disc" size={28} label={t('MapView.loadingImage')} />
               </div>
            ) : null}

            {/* Region chrome (screen-space, upright): glyph + name; a click enters the child map. */}
            {baseReady ? <MapRegionChrome regions={regions} viewport={viewport} clipRect={clipRect} interactive={interactive} selectedId={selectedRegionId} excludedPlaceIds={excludedPlaceIds} filterMode={tagFilterMode} chromeScale={chromeScale} brokenIds={brokenIdSet} onEnter={handleEnter} /> : null}

            {/* Transform gizmo (screen-space) for the selected region: scale grips + rotate knob, above the body. */}
            {baseReady && selectedRegion ? <MapRegionGizmo region={selectedRegion} viewport={viewport} clipRect={clipRect} /> : null}

            {/* Path region outline handles (above the gizmo): tangent arms under the vertex dots, so an anchor grab wins. */}
            {baseReady && selectedRegion && selectedRegion.shape.kind === 'path' ? (
               <>
                  <MapRegionPathTangentHandles region={selectedRegion} viewport={viewport} />
                  <MapRegionPathVertexHandles region={selectedRegion} viewport={viewport} suppressMenuRef={suppressMenuRef} />
               </>
            ) : null}

            {/* POI markers (screen-space): click selects, drag moves, double-click opens detail; inert while a
                creation tool is armed. */}
            {baseReady ? <MapPinsLayer viewport={viewport} interactive={interactive} editable={editable} chromeScale={chromeScale} excludedPlaceIds={excludedPlaceIds} filterMode={tagFilterMode} /> : null}

            {/* Saved paths (world layer): casing + coloured core, click-select + vertex handles in the select tool. */}
            {baseReady ? <MapPathsLayer viewport={viewport} interactive={interactive} editable={editable} scale={map.scale} chromeScale={chromeScale} suppressMenuRef={suppressMenuRef} /> : null}

            {/* Saved measurements (world layer): rulers + compasses with derived reading chips; click-select + move
                in the select tool, hidden as a group by the measurements toggle. */}
            {baseReady ? <MapMeasurementsLayer viewport={viewport} interactive={interactive} editable={editable} scale={map.scale} chromeScale={chromeScale} /> : null}

            {/* Minimap locator (screen-space, top-right): thumbnail + camera-view rect; click/drag recenters. */}
            {baseReady && baseUrl ? <MapMinimap viewport={viewport} clip={clipRect} dims={dims} baseUrl={baseUrl} /> : null}

            {/* Live region box-draw preview (rect / ellipse / regular polygon), projected from the snapped corners. */}
            {regionBox ? (
               <span
                  className="pointer-events-none absolute rounded-md border-2 border-dashed border-ring bg-ring/10"
                  style={{ left: regionBox.left, top: regionBox.top, width: regionBox.width, height: regionBox.height }}
               />
            ) : null}

            {/* Freeform region draw preview: the in-progress ring (casing/core + rubber-band + closing hint). */}
            {drawingRegionPoly ? <MapRegionPolyDrawLayer points={regionPolyDraw.points} cursor={regionPolyDraw.cursor} viewport={viewport} /> : null}

            {/* Live calibration segment: casing/core stroke + ringed endpoints, so it reads over any map. */}
            {calibrating && calScreenA && calScreenB ? (
               <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
                  <line x1={calScreenA.x} y1={calScreenA.y} x2={calScreenB.x} y2={calScreenB.y} stroke={MAP_OVERLAY_CASING} strokeWidth={MAP_OVERLAY_CASING_WIDTH} strokeDasharray="5 4" />
                  <line x1={calScreenA.x} y1={calScreenA.y} x2={calScreenB.x} y2={calScreenB.y} stroke={MAP_OVERLAY_CORE} strokeWidth={MAP_OVERLAY_CORE_WIDTH} strokeDasharray="5 4" />
                  <circle cx={calScreenA.x} cy={calScreenA.y} r={4} fill={MAP_OVERLAY_CORE} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />
                  <circle cx={calScreenB.x} cy={calScreenB.y} r={4} fill={MAP_OVERLAY_CORE} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />
               </svg>
            ) : null}

            {/* Measure-tool draw preview: the in-progress ruler line or compass circle before it commits. */}
            {measuring ? <MapMeasureDrawLayer kind={measureKind} start={measureDraw.start} cursor={measureDraw.cursor} viewport={viewport} scale={map.scale} /> : null}

            {/* Path-draw preview: the in-progress route (casing/core + rubber-band) before it commits. */}
            {drawingPath ? <MapPathDrawLayer points={pathDraw.points} cursor={pathDraw.cursor} viewport={viewport} /> : null}

            {/* Snap marker: the caught significant point / crossing while a drawing or editing gesture snaps. */}
            <MapSnapIndicator viewport={viewport} />

            {/* Pick hint, shown until the first point lands. */}
            {calibrating && !calibrate.first ? (
               <span className={cn('pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full px-3 py-1 text-xs text-foreground', MAP_FROST)}>
                  {t('MapView.scale.pickHint')}
               </span>
            ) : null}
         </div>

         {/* Calibration confirm: real length + unit for the drawn segment. */}
         {calibrating && calibrate.pending && calPopoverStyle ? (
            <CalibratePopover style={calPopoverStyle} onConfirm={handleCalibrateConfirm} onCancel={() => calibrate.reset()} />
         ) : null}

         {/* Region right-click menu: enter (fly-in) / details / delete, at the cursor. Enter reuses the pill's
             fly-in so the child map opens the same way from either path. */}
         {regionMenu ? (
            <MapRegionContextMenu
               region={regionMenu.region}
               screen={{ x: regionMenu.x, y: regionMenu.y }}
               editable={editable}
               onEnter={handleEnter}
               onDetails={handleOpenRegion}
               onDelete={(region) => void deleteRegion(region.id)}
               onClose={() => setRegionMenu(null)}
            />
         ) : null}

         {/* The Extract/Link dialogs, driven by the store's regionOpRequest signal (menu / window / palette). */}
         <MapRegionOpFlow />

         {/* Place detail windows: draggable, non-modal, clamped to the surface rect. Several may be open at once,
             keyed by kind:id so a bring-to-front reorder never remounts (and drops an in-progress edit buffer);
             z-index rises with the open-set index so the front-most sits highest. A stale id renders nothing. */}
         {openPlaces.map((place, index) => {
            const zIndex = MAP_WINDOW_Z_BASE + index;
            const onFocus = () => focusPlace(place.kind, place.id);
            if (place.kind === 'poi') {
               const poi = pins.find((pin) => pin.id === place.id && pin.kind === 'poi') as MapPoi | undefined;
               return poi ? <MapPoiWindow key={`poi:${poi.id}`} poi={poi} clipRect={clipRect} viewport={viewport} cascadeIndex={index} zIndex={zIndex} onFocus={onFocus} /> : null;
            }
            const region = regions.find((entry) => entry.id === place.id);
            return region ? <MapRegionWindow key={`region:${region.id}`} region={region} clipRect={clipRect} viewport={viewport} cascadeIndex={index} zIndex={zIndex} onFocus={onFocus} /> : null;
         })}

         {/* Floating selection toolbar (screen chrome), anchored to the selected object. It self-gates to Edit
             and suppresses while a detail window is open; mounted only with a live selection. */}
         {selectedPinId || selectedRegionId || selectedPathId || selectedMeasurementId ? (
            <MapSelectionToolbar viewport={viewport} clipRect={clipRect} />
         ) : null}
      </div>
   );
}
