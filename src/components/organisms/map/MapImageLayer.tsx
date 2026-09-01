// -- React Imports --
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { MapTiles } from './MapTiles';
import { MapRegionShapes } from './MapRegionShapes';
import { MapRegionChrome } from './MapRegionChrome';
import { MapPinsLayer } from './MapPinsLayer';
import { MapPoiWindow } from './MapPoiWindow';
import { MapRegionWindow } from './MapRegionWindow';
import { MistSpinner } from '@/components/molecules/MistSpinner';

// -- Hook Imports --
import { useMapCamera } from './useMapCamera';
import { useMapBaseTexture } from './useMapBaseTexture';
import { useMapRegionDraw } from './useMapRegionDraw';
import { useMapPoiPlace } from './useMapPoiPlace';

// -- Geometry Imports --
import { regionWorldAABB } from '@/lib/maps/regionGeometry';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { MapNode, MapPoi, MapRegion } from '@/lib/types/map';

/*
 * The map render surface: a CSS-transform world layer panned by drag and zoomed to the cursor by wheel. The
 * base texture sits at world (0,0) sized to the SOURCE dimensions - the whole source `<img>` for a
 * common-case map, or the overview stretched up (with full-res tiles) for an oversized one. Regions render
 * as SVG shapes INSIDE the world layer (exact-shape enter hit) with UPRIGHT HTML chrome projected over it;
 * POIs render as screen-space markers, with a draggable detail window. The active tool switches the surface
 * between panning, drawing a region, and dropping a POI. `max-w-none` keeps the image from being clamped
 * inside the zero-size transform container.
 */

export function MapImageLayer({ map }: { map: MapNode }) {
   const { t } = useTranslation();
   const surfaceRef = useRef<HTMLDivElement>(null);
   const dims = map.dims!; // rendered only when an image (and thus dims) is present
   const { viewport, onPointerDown, onPointerMove, onPointerUp, onWheel } = useMapCamera(surfaceRef, map.id, dims, map.viewport);
   const baseUrl = useMapBaseTexture(map);

   const tool = useMapStore((state) => state.tool);
   const regions = useMapStore((state) => state.regions);
   const pins = useMapStore((state) => state.pins);
   const selectedRegionId = useMapStore((state) => state.selectedRegionId);
   const openPoiId = useMapStore((state) => state.openPoiId);
   const openRegionId = useMapStore((state) => state.openRegionId);
   const { enterRegion, openRegion, createRegion, placePoi, stampQuickPin, selectRegion, clearSelection, deleteSelection } = useMapActions();
   const regionDraw = useMapRegionDraw(surfaceRef, viewport, dims, (bounds) => void createRegion(bounds));
   const poiPlace = useMapPoiPlace(surfaceRef, viewport, dims, (x, y) => void placePoi(x, y));
   // The quick tool reuses the click-to-place gesture: a click stamps the armed legend type at that world point.
   const quickPlace = useMapPoiPlace(surfaceRef, viewport, dims, (x, y) => void stampQuickPin(x, y));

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
   const handleSelectRegion = useCallback((region: MapRegion) => selectRegion(region.id), [selectRegion]);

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

   const tiled = !!map.tileset && !!map.imageAssetHash;
   const drawing = tool === 'region';
   const placing = tool === 'poi';
   const stamping = tool === 'quick';
   const selecting = tool === 'select';
   const interactive = tool === 'pan' || selecting; // regions + pins respond while panning or selecting

   // The surface pointer handlers switch by tool: pan (camera), drag-out a region, drop a POI, stamp a quick-pin,
   // or select (camera pan + a press on empty space clears the selection).
   const surfaceHandlers = drawing
      ? { onPointerDown: regionDraw.onPointerDown, onPointerMove: regionDraw.onPointerMove, onPointerUp: regionDraw.onPointerUp }
      : placing
        ? { onPointerDown: poiPlace.onPointerDown, onPointerUp: poiPlace.onPointerUp }
        : stamping
          ? { onPointerDown: quickPlace.onPointerDown, onPointerUp: quickPlace.onPointerUp }
          : selecting
            ? { onPointerDown: (event: ReactPointerEvent) => { clearSelection(); onPointerDown(event); }, onPointerMove, onPointerUp, onWheel }
            : { onPointerDown, onPointerMove, onPointerUp, onWheel };

   // Delete/Backspace removes the current selection while the select tool is active (ignored while typing).
   useEffect(() => {
      if (!selecting) return;
      const onKey = (event: KeyboardEvent) => {
         if (event.key !== 'Delete' && event.key !== 'Backspace') return;
         const el = document.activeElement as HTMLElement | null;
         if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
         const { selectedPinId, selectedRegionId } = useMapStore.getState();
         if (!selectedPinId && !selectedRegionId) return;
         event.preventDefault();
         void deleteSelection();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
   }, [selecting, deleteSelection]);

   const openPoi = openPoiId ? (pins.find((pin) => pin.id === openPoiId && pin.kind === 'poi') as MapPoi | undefined) : undefined;
   const openRegionEntry = openRegionId ? regions.find((region) => region.id === openRegionId) : undefined;

   return (
      <div className="absolute inset-0 overflow-hidden bg-muted/30">
         <div
            ref={surfaceRef}
            className={cn('absolute inset-0 touch-none select-none', drawing || placing || stamping ? 'cursor-crosshair' : selecting ? 'cursor-default' : 'cursor-grab active:cursor-grabbing')}
            // Drag pans the camera; suppress the browser's native image-drag and the right-click menu so a
            // left- or right-drag never starts a ghost image or pops a context menu over the map.
            onDragStart={(event) => event.preventDefault()}
            onContextMenu={(event) => event.preventDefault()}
            {...surfaceHandlers}
         >
            {baseUrl ? (
               <div
                  className="absolute left-0 top-0 origin-top-left"
                  style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`, willChange: 'transform' }}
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

                  {/* Region shapes (SVG, in the world layer): single-click opens detail, double-click enters;
                      the select tool makes a click select the region instead. */}
                  <MapRegionShapes regions={regions} dims={dims} interactive={interactive} selecting={selecting} selectedId={selectedRegionId} onSelect={handleSelectRegion} onOpen={handleOpenRegion} onEnter={handleEnter} />
               </div>
            ) : (
               <div className="flex h-full items-center justify-center text-muted-foreground">
                  <MistSpinner variant="disc" size={28} label={t('MapView.loadingImage')} />
               </div>
            )}

            {/* Region chrome (screen-space, upright): glyph + name; single-click opens detail, double-click enters. */}
            {baseUrl ? <MapRegionChrome regions={regions} viewport={viewport} interactive={interactive} selecting={selecting} selectedId={selectedRegionId} onSelect={handleSelectRegion} onOpen={handleOpenRegion} onEnter={handleEnter} /> : null}

            {/* POI markers (screen-space): select/drag/open while panning, inert while a placement tool is armed. */}
            {baseUrl ? <MapPinsLayer viewport={viewport} interactive={interactive} selecting={selecting} /> : null}

            {/* Live region-draw preview. */}
            {regionDraw.preview ? (
               <span
                  className="pointer-events-none absolute rounded-md border-2 border-dashed border-ring bg-ring/10"
                  style={{ left: regionDraw.preview.left, top: regionDraw.preview.top, width: regionDraw.preview.width, height: regionDraw.preview.height }}
               />
            ) : null}
         </div>

         {/* Place detail windows: draggable, non-modal, clamped to the surface rect. At most one is open. */}
         {openPoi ? <MapPoiWindow poi={openPoi} clipRect={clipRect} viewport={viewport} /> : null}
         {openRegionEntry ? <MapRegionWindow region={openRegionEntry} clipRect={clipRect} viewport={viewport} /> : null}
      </div>
   );
}
