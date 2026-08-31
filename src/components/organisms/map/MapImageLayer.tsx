// -- React Imports --
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Maximize } from 'lucide-react';

// -- Component Imports --
import { MapTiles } from './MapTiles';
import { MapRegionsLayer } from './MapRegionsLayer';
import { MistSpinner } from '@/components/molecules/MistSpinner';

// -- Hook Imports --
import { useMapCamera } from './useMapCamera';
import { useMapBaseTexture } from './useMapBaseTexture';
import { useMapRegionDraw } from './useMapRegionDraw';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { MapNode } from '@/lib/types/map';

/*
 * The map render surface: a CSS-transform world layer panned by drag and zoomed to the cursor by wheel, with
 * region overlays projected over it. The base texture sits at world (0,0) sized to the SOURCE dimensions -
 * the whole source `<img>` for a common-case map, or the overview stretched up (with full-res tiles) for an
 * oversized one. The active tool switches the surface between panning and dragging out a new region. Region
 * overlays are entered on click (seeding the fly-in with their on-screen box). `max-w-none` keeps the image
 * from being clamped inside the zero-size transform container.
 */

export function MapImageLayer({ map }: { map: MapNode }) {
   const { t } = useTranslation();
   const surfaceRef = useRef<HTMLDivElement>(null);
   const dims = map.dims!; // rendered only when an image (and thus dims) is present
   const { viewport, onPointerDown, onPointerMove, onPointerUp, onWheel, fitToView } = useMapCamera(surfaceRef, map.id, dims, map.viewport);
   const baseUrl = useMapBaseTexture(map);

   const tool = useMapStore((state) => state.tool);
   const regions = useMapStore((state) => state.regions);
   const { enterRegion, createRegion } = useMapActions();
   const regionDraw = useMapRegionDraw(surfaceRef, viewport, dims, (bounds) => void createRegion(bounds));

   // Clip size for tile culling; measured synchronously so the first frame is correct, then kept current.
   const [clip, setClip] = useState(() => ({ width: 0, height: 0 }));
   useEffect(() => {
      const el = surfaceRef.current;
      if (!el) return;
      setClip({ width: el.clientWidth, height: el.clientHeight });
      const observer = new ResizeObserver(() => setClip({ width: el.clientWidth, height: el.clientHeight }));
      observer.observe(el);
      return () => observer.disconnect();
   }, []);

   const tiled = !!map.tileset && !!map.imageAssetHash;
   const drawing = tool === 'region';

   // The surface pointer handlers switch by tool: pan (camera) vs drag-out a region.
   const surfaceHandlers = drawing
      ? { onPointerDown: regionDraw.onPointerDown, onPointerMove: regionDraw.onPointerMove, onPointerUp: regionDraw.onPointerUp }
      : { onPointerDown, onPointerMove, onPointerUp, onWheel };

   return (
      <div className="absolute inset-0 overflow-hidden bg-muted/30">
         <div
            ref={surfaceRef}
            className={cn('absolute inset-0 touch-none select-none', drawing ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing')}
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
                        clip={clip}
                     />
                  ) : null}
               </div>
            ) : (
               <div className="flex h-full items-center justify-center text-muted-foreground">
                  <MistSpinner variant="disc" size={28} label={t('MapView.loadingImage')} />
               </div>
            )}

            {/* Region overlays (screen-space): enterable while panning, inert while drawing. */}
            {baseUrl ? <MapRegionsLayer regions={regions} viewport={viewport} interactive={!drawing} onEnter={enterRegion} /> : null}

            {/* Live region-draw preview. */}
            {regionDraw.preview ? (
               <span
                  className="pointer-events-none absolute rounded-md border-2 border-dashed border-ring bg-ring/10"
                  style={{ left: regionDraw.preview.left, top: regionDraw.preview.top, width: regionDraw.preview.width, height: regionDraw.preview.height }}
               />
            ) : null}
         </div>

         {/* Fit-to-view: re-frames the whole image, escaping a lost or over-zoomed camera. */}
         <button
            type="button"
            onClick={fitToView}
            title={t('MapView.fitToView')}
            aria-label={t('MapView.fitToView')}
            className="absolute bottom-4 right-4 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card/90 text-muted-foreground shadow-sm backdrop-blur-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
         >
            <Maximize className="h-4 w-4" />
         </button>
      </div>
   );
}
