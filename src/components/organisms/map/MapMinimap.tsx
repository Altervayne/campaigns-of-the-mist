// -- React Imports --
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Minimap Imports --
import { minimapBox, minimapPointToWorld, minimapViewportRect } from '@/lib/maps/mapMinimap';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapDims } from '@/lib/types/map';

/*
 * The minimap locator: top-right frosted chrome showing a constant-size thumbnail of the whole node with a
 * rectangle marking the current camera view. The box preserves the source aspect ratio; the rectangle is the
 * visible world rect projected in and clamped to the box, so it tracks pan/zoom live. Clicking or dragging on
 * the box recenters the camera on that world point (a one-way request through the store, honored by the
 * surface camera). Theme-tokened + frosted.
 */

/** The minimap thumbnail's long-edge size on screen. */
const LONG_EDGE_PX = 160;

export function MapMinimap({ viewport, clip, dims, baseUrl }: { viewport: Viewport; clip: { width: number; height: number }; dims: MapDims; baseUrl: string }) {
   const { t } = useTranslation();
   const { centerOn } = useMapActions();
   const boxRef = useRef<HTMLDivElement>(null);

   const box = minimapBox(dims, LONG_EDGE_PX);
   const rect = minimapViewportRect(dims, viewport, clip, box);

   // Recenter the camera on the world point under a box-local pointer position.
   const recenterFrom = (clientX: number, clientY: number) => {
      const el = boxRef.current;
      if (!el) return;
      const bounds = el.getBoundingClientRect();
      const world = minimapPointToWorld(dims, box, clientX - bounds.left, clientY - bounds.top);
      centerOn(world.x, world.y);
   };

   const handlePointerDown = (event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      recenterFrom(event.clientX, event.clientY);
      const onMove = (moveEvent: PointerEvent) => recenterFrom(moveEvent.clientX, moveEvent.clientY);
      const onUp = () => {
         window.removeEventListener('pointermove', onMove);
         window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
   };

   return (
      <div className={cn('absolute right-4 top-3 z-20 rounded-md p-1', MAP_FROST)}>
         <div
            ref={boxRef}
            className="relative cursor-pointer overflow-hidden rounded"
            style={{ width: box.width, height: box.height }}
            onPointerDown={handlePointerDown}
            role="button"
            aria-label={t('MapView.minimap.label')}
            title={t('MapView.minimap.recenter')}
         >
            <img src={baseUrl} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill" />
            {/* The camera-view rectangle, over the thumbnail. */}
            <span className="pointer-events-none absolute border-2 border-ring bg-ring/10" style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }} aria-hidden />
         </div>
      </div>
   );
}
