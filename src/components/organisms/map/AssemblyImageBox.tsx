// -- React Imports --
import { type PointerEvent as ReactPointerEvent } from 'react';

// -- Hook Imports --
import { type ResizeCorner } from './useAssemblyDrag';

// -- Type Imports --
import type { AssemblyImage } from '@/lib/types/map';

/*
 * One assembly layer, rendered INSIDE the world transform at level-0 coordinates: the source image filling
 * its scaled box, with a selection outline and four corner resize handles when selected. Chrome is
 * counter-scaled by zoom (world size = screen px / zoom) so the outline and handles stay a constant
 * on-screen size at any camera zoom. Theme tokens only. Dragging the box moves it; dragging a handle scales.
 */

const HANDLE_SCREEN_PX = 12;
const OUTLINE_SCREEN_PX = 2;

const CORNERS: { corner: ResizeCorner; left: number; top: number; cursor: string }[] = [
   { corner: 'nw', left: 0, top: 0, cursor: 'nwse-resize' },
   { corner: 'ne', left: 1, top: 0, cursor: 'nesw-resize' },
   { corner: 'sw', left: 0, top: 1, cursor: 'nesw-resize' },
   { corner: 'se', left: 1, top: 1, cursor: 'nwse-resize' },
];

interface AssemblyImageBoxProps {
   image: AssemblyImage;
   url: string | undefined;
   zoom: number;
   selected: boolean;
   /** When false (during a bake), the layer is inert. */
   interactive: boolean;
   onBeginMove: (image: AssemblyImage, event: ReactPointerEvent) => void;
   onBeginResize: (image: AssemblyImage, corner: ResizeCorner, event: ReactPointerEvent) => void;
}

export function AssemblyImageBox({ image, url, zoom, selected, interactive, onBeginMove, onBeginResize }: AssemblyImageBoxProps) {
   const width = image.dims.width * image.scale;
   const height = image.dims.height * image.scale;
   const outline = OUTLINE_SCREEN_PX / zoom;
   const handle = HANDLE_SCREEN_PX / zoom;

   return (
      <div
         className="absolute"
         style={{
            left: image.x,
            top: image.y,
            width,
            height,
            zIndex: image.z,
            transform: image.rotation ? `rotate(${image.rotation}deg)` : undefined,
            cursor: interactive ? 'move' : 'default',
            touchAction: 'none',
         }}
         onPointerDown={interactive ? (event) => onBeginMove(image, event) : undefined}
      >
         {url ? (
            <img src={url} alt="" draggable={false} className="pointer-events-none block h-full w-full select-none" />
         ) : (
            <div className="h-full w-full bg-muted/60" />
         )}

         {/* Selection outline, counter-scaled so it reads at a constant screen weight. */}
         {selected ? (
            <span
               className="pointer-events-none absolute inset-0"
               style={{ boxShadow: `0 0 0 ${outline}px rgb(var(--ring))` }}
               aria-hidden
            />
         ) : null}

         {/* Corner resize handles (single-selection scale). */}
         {selected && interactive
            ? CORNERS.map(({ corner, left, top, cursor }) => (
                 <span
                    key={corner}
                    className="absolute rounded-sm border bg-background"
                    style={{
                       left: `${left * 100}%`,
                       top: `${top * 100}%`,
                       width: handle,
                       height: handle,
                       borderWidth: outline,
                       borderColor: 'rgb(var(--ring))',
                       transform: 'translate(-50%, -50%)',
                       cursor,
                       touchAction: 'none',
                    }}
                    onPointerDown={(event) => onBeginResize(image, corner, event)}
                 />
              ))
            : null}
      </div>
   );
}
