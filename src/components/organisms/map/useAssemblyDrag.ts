// -- React Imports --
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

// -- Snap Imports --
import { computeGuides, type GuideSegment, type Rect } from '@/lib/board/boardSnapping';
import { layerAABB } from '@/lib/maps/mapAssembly';

// -- Store Imports --
import { useMapStore, useMapActions, MIN_ASSEMBLY_SCALE } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { AssemblyImage } from '@/lib/types/map';

/*
 * Pointer logic for manipulating an assembly layer: drag to move (with snap + alignment guides against the
 * other layers, reusing the board snap engine) and drag a corner to scale uniformly (opposite corner
 * pinned). Edits are in-memory during the drag and persisted once on release. Handlers read the live layer
 * set from the store at gesture start, so a stale render never moves the wrong box.
 */

/** A resize handle corner; the pinned anchor is always the opposite corner. */
export type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

/** Snap distance in SCREEN px; divided by zoom to a world threshold so it feels constant on screen. */
const SNAP_SCREEN_PX = 6;

interface UseAssemblyDragResult {
   /** Active alignment guides in world coords (drawn during a move), empty when idle. */
   guides: GuideSegment[];
   beginMove: (image: AssemblyImage, event: ReactPointerEvent) => void;
   beginResize: (image: AssemblyImage, corner: ResizeCorner, event: ReactPointerEvent) => void;
}

export function useAssemblyDrag(viewport: Viewport): UseAssemblyDragResult {
   const { moveAssemblyImage, scaleAssemblyImage, commitAssembly, selectAssemblyImage } = useMapActions();
   const [guides, setGuides] = useState<GuideSegment[]>([]);
   const zoom = viewport.zoom;
   // Live zoom for the window listeners, so a wheel mid-drag stays consistent without re-binding.
   const zoomRef = useRef(zoom);
   useEffect(() => { zoomRef.current = zoom; }, [zoom]);

   /** The other layers' world AABBs (snap targets), excluding the one being dragged. */
   const otherRects = useCallback((movingId: string): Rect[] => {
      const images = useMapStore.getState().map?.assembly?.images ?? [];
      return images.filter((image) => image.id !== movingId).map(layerAABB);
   }, []);

   const beginMove = useCallback((image: AssemblyImage, event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation(); // never pan the surface from a layer press
      selectAssemblyImage(image.id, event.shiftKey);
      const startPointer = { x: event.clientX, y: event.clientY };
      const startPos = { x: image.x, y: image.y };
      const width = image.dims.width * image.scale;
      const height = image.dims.height * image.scale;
      const targets = otherRects(image.id);
      let moved = false;

      const onMove = (moveEvent: PointerEvent) => {
         const z = zoomRef.current;
         let x = startPos.x + (moveEvent.clientX - startPointer.x) / z;
         let y = startPos.y + (moveEvent.clientY - startPointer.y) / z;
         if (Math.abs(x - startPos.x) > 0 || Math.abs(y - startPos.y) > 0) moved = true;
         const { adjust, guides: active } = computeGuides({ x, y, width, height }, targets, SNAP_SCREEN_PX / z);
         x += adjust.x;
         y += adjust.y;
         moveAssemblyImage(image.id, x, y);
         setGuides(active);
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         setGuides([]);
         if (moved) commitAssembly();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   }, [moveAssemblyImage, commitAssembly, selectAssemblyImage, otherRects]);

   const beginResize = useCallback((image: AssemblyImage, corner: ResizeCorner, event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      selectAssemblyImage(image.id, false);
      const startPointer = { x: event.clientX, y: event.clientY };
      const start = { x: image.x, y: image.y, scale: image.scale };
      const natural = image.dims;
      // The pinned corner (opposite the dragged one), in world coords, held fixed through the scale.
      const w0 = natural.width * start.scale;
      const h0 = natural.height * start.scale;
      const anchor = {
         x: corner === 'nw' || corner === 'sw' ? start.x + w0 : start.x,
         y: corner === 'nw' || corner === 'ne' ? start.y + h0 : start.y,
      };
      let moved = false;

      const onMove = (moveEvent: PointerEvent) => {
         const z = zoomRef.current;
         const dxWorld = (moveEvent.clientX - startPointer.x) / z;
         const dyWorld = (moveEvent.clientY - startPointer.y) / z;
         if (dxWorld !== 0 || dyWorld !== 0) moved = true;
         // The dragged corner's distance from the pinned anchor sets the new size; keep aspect via the
         // larger axis ratio, so a uniform scale never distorts the image.
         const cornerX = corner === 'ne' || corner === 'se' ? start.x + w0 + dxWorld : start.x + dxWorld;
         const cornerY = corner === 'sw' || corner === 'se' ? start.y + h0 + dyWorld : start.y + dyWorld;
         const width = Math.abs(cornerX - anchor.x);
         const height = Math.abs(cornerY - anchor.y);
         const scale = Math.max(MIN_ASSEMBLY_SCALE, Math.max(width / natural.width, height / natural.height));
         const w = natural.width * scale;
         const h = natural.height * scale;
         // Re-place the top-left so the pinned corner stays put.
         const x = corner === 'nw' || corner === 'sw' ? anchor.x - w : anchor.x;
         const y = corner === 'nw' || corner === 'ne' ? anchor.y - h : anchor.y;
         scaleAssemblyImage(image.id, scale);
         moveAssemblyImage(image.id, x, y);
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
         if (moved) commitAssembly();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   }, [scaleAssemblyImage, moveAssemblyImage, commitAssembly, selectAssemblyImage]);

   return { guides, beginMove, beginResize };
}
