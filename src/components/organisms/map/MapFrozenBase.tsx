// -- React Imports --
import { useLayoutEffect, useRef } from 'react';

/*
 * The frozen base image for the level cross-fade cover. When the outgoing level's decoded pixels are on hand
 * (an ImageBitmap), it paints them into a canvas in a layout effect - synchronous drawImage, in the first cover
 * frame - so the frozen base appears WITH its markup, never a re-decoding <img> that leaves the markup floating
 * over a blank surface for a frame. Without a bitmap it falls back to the object-URL <img> (which re-decodes,
 * today's behavior). Sized to the outgoing SOURCE dims (the world layer's transform scales it), matching the
 * live image layer exactly; the canvas backing store is the bitmap's own (overview) size, stretched up by CSS.
 */

export function MapFrozenBase({ bitmap, url, dims }: { bitmap: ImageBitmap | null; url: string; dims: { width: number; height: number } }) {
   const canvasRef = useRef<HTMLCanvasElement>(null);
   useLayoutEffect(() => {
      if (!bitmap) return;
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bitmap, 0, 0);
   }, [bitmap]);

   if (bitmap) {
      return (
         <canvas
            ref={canvasRef}
            width={bitmap.width}
            height={bitmap.height}
            className="pointer-events-none absolute left-0 top-0 max-w-none select-none"
            style={{ width: dims.width, height: dims.height }}
         />
      );
   }
   return (
      <img
         src={url}
         alt=""
         draggable={false}
         className="pointer-events-none absolute left-0 top-0 max-w-none select-none"
         style={{ width: dims.width, height: dims.height }}
      />
   );
}
