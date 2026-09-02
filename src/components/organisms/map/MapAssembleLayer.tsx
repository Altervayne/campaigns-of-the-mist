// -- React Imports --
import { useCallback, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';

// -- Component Imports --
import { AssemblyImageBox } from './AssemblyImageBox';
import { AssembleDropZone } from './AssembleDropZone';

// -- Hook Imports --
import { useFileDrop } from '@/hooks/useFileDrop';
import { useAssembleCamera } from './useAssembleCamera';
import { useAssemblyTextures } from './useAssemblyTextures';
import { useAssemblyDrag } from './useAssemblyDrag';

// -- Geometry Imports --
import { assemblyBounds } from '@/lib/maps/mapAssembly';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { AssemblyImage } from '@/lib/types/map';

/*
 * The assemble render surface: the node's source LAYERS shown as directly-manipulable boxes in a pan/zoom
 * world layer, distinct from the baked background. Drag a layer to move (snap + guides against the others),
 * drag a corner to scale; a press on empty space clears the selection and pans. Dropping images anywhere on
 * the surface adds layers (the drop handlers ride the root, so they never block manipulation). The baked
 * background is not shown here - this is the source being edited, baked back into it via the toolbar.
 */

const ACCEPTED_IMAGES = '.png,.jpg,.jpeg,.webp,.gif,.avif';

/** Stable empty-layer fallback, so a layerless assembly keeps a constant array identity across renders. */
const NO_LAYERS: AssemblyImage[] = [];

export function MapAssembleLayer() {
   const surfaceRef = useRef<HTMLDivElement>(null);
   const images = useMapStore((state) => state.map?.assembly?.images) ?? NO_LAYERS;
   const selectedIds = useMapStore((state) => state.selectedAssemblyIds);
   const { addAssemblyImage, selectAssemblyImage } = useMapActions();

   const bounds = useMemo(() => assemblyBounds(images), [images]);
   const camera = useAssembleCamera(surfaceRef, bounds);
   const { viewport } = camera;
   const textures = useAssemblyTextures(images);
   const { guides, beginMove, beginResize } = useAssemblyDrag(viewport);

   const onFiles = useCallback((files: File[]) => {
      // Sequential so each layer's z/stagger is computed against the previous add, not a race.
      void (async () => {
         for (const file of files) await addAssemblyImage(file);
      })();
   }, [addAssemblyImage]);
   const { getRootProps, getInputProps, isDragActive, openPicker } = useFileDrop({ onFiles, accept: ACCEPTED_IMAGES, multiple: true, noClick: true });

   // A press on empty space clears the selection, then pans the camera.
   const onSurfacePointerDown = useCallback((event: ReactPointerEvent) => {
      selectAssemblyImage(null);
      camera.onPointerDown(event);
   }, [selectAssemblyImage, camera]);

   // Project a world point to the surface's screen space (matches the world layer transform).
   const toScreen = (wx: number, wy: number) => ({ x: viewport.x + wx * viewport.zoom, y: viewport.y + wy * viewport.zoom });
   const ordered = [...images].sort((a, b) => a.z - b.z);

   return (
      <div className="absolute inset-0 overflow-hidden bg-muted/30">
         <div
            ref={surfaceRef}
            className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
            onDragStart={(event) => event.preventDefault()}
            onContextMenu={(event) => event.preventDefault()}
            onPointerDown={onSurfacePointerDown}
            onPointerMove={camera.onPointerMove}
            onPointerUp={camera.onPointerUp}
            onWheel={camera.onWheel}
            {...getRootProps()}
         >
            <div
               className="absolute left-0 top-0 origin-top-left"
               style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`, willChange: 'transform' }}
            >
               {ordered.map((image) => (
                  <AssemblyImageBox
                     key={image.id}
                     image={image}
                     url={textures[image.assetHash]}
                     zoom={viewport.zoom}
                     selected={selectedIds.includes(image.id)}
                     interactive
                     onBeginMove={beginMove}
                     onBeginResize={beginResize}
                  />
               ))}
            </div>

            {/* Alignment guides (screen space): a vertical/horizontal line per active snap. */}
            {guides.length ? (
               <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible text-primary" aria-hidden>
                  {guides.map((guide, index) => {
                     if (guide.axis === 'x') {
                        const at = toScreen(guide.coord, 0).x;
                        const from = toScreen(0, guide.from).y;
                        const to = toScreen(0, guide.to).y;
                        return <line key={index} x1={at} y1={from} x2={at} y2={to} stroke="currentColor" strokeWidth={1} />;
                     }
                     const at = toScreen(0, guide.coord).y;
                     const from = toScreen(guide.from, 0).x;
                     const to = toScreen(guide.to, 0).x;
                     return <line key={index} x1={from} y1={at} x2={to} y2={at} stroke="currentColor" strokeWidth={1} />;
                  })}
               </svg>
            ) : null}

            <AssembleDropZone empty={images.length === 0} dragActive={isDragActive} onPick={openPicker} />
            <input {...getInputProps()} />
         </div>
      </div>
   );
}
