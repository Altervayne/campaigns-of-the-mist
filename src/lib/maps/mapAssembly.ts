// -- Camera Imports --
import { centerViewport } from '@/lib/board/boardCoordinates';
import { clampZoom } from './mapCamera';

// -- Type Imports --
import type { Rect } from '@/lib/board/boardSnapping';
import type { Viewport } from '@/lib/types/board';
import type { AssemblyImage } from '@/lib/types/map';

/*
 * Pure geometry for the multi-image assembly: the world-space box each source layer occupies, the union
 * bounds the bake composites into, and the camera that frames those bounds. No decoding, no canvas, no
 * React - just numbers - so it unit-tests like the camera. Rotation is about the box CENTER (the CSS
 * default), so the AABB of a rotated layer accounts for both extents.
 */

/** A layer's world box before rotation: top-left {@link AssemblyImage.x}/`y`, size = natural dims x scale. */
export function layerBox(image: AssemblyImage): Rect {
   return { x: image.x, y: image.y, width: image.dims.width * image.scale, height: image.dims.height * image.scale };
}

/**
 * The axis-aligned bounding box of a rectangle rotated about its own center. A top-left `(x, y)` box of
 * `width` x `height` turned `rotationDeg` degrees; the result re-centers on the same center with the
 * rotated half-extents. Rotation 0 returns the box unchanged.
 */
export function rotatedRectAABB(x: number, y: number, width: number, height: number, rotationDeg: number): Rect {
   if (!rotationDeg) return { x, y, width, height };
   const rad = (rotationDeg * Math.PI) / 180;
   const cos = Math.abs(Math.cos(rad));
   const sin = Math.abs(Math.sin(rad));
   const halfWidth = (width * cos + height * sin) / 2;
   const halfHeight = (width * sin + height * cos) / 2;
   const cx = x + width / 2;
   const cy = y + height / 2;
   return { x: cx - halfWidth, y: cy - halfHeight, width: halfWidth * 2, height: halfHeight * 2 };
}

/** One layer's world-space AABB, rotation included. */
export function layerAABB(image: AssemblyImage): Rect {
   const box = layerBox(image);
   return rotatedRectAABB(box.x, box.y, box.width, box.height, image.rotation);
}

/** The union AABB over every layer's world box, or `null` for an empty assembly. */
export function assemblyBounds(images: AssemblyImage[]): Rect | null {
   if (images.length === 0) return null;
   let minX = Infinity;
   let minY = Infinity;
   let maxX = -Infinity;
   let maxY = -Infinity;
   for (const image of images) {
      const aabb = layerAABB(image);
      minX = Math.min(minX, aabb.x);
      minY = Math.min(minY, aabb.y);
      maxX = Math.max(maxX, aabb.x + aabb.width);
      maxY = Math.max(maxY, aabb.y + aabb.height);
   }
   return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * The viewport that frames `bounds` centered in a clip of `clip`, with `padding` screen px of margin and
 * the zoom clamped to the map range. A zero clip or degenerate bounds returns the origin viewport, so a
 * first-frame miss never yields NaN.
 */
export function fitViewportToBounds(bounds: Rect, clip: { width: number; height: number }, padding = 48): Viewport {
   if (clip.width <= 0 || clip.height <= 0 || bounds.width <= 0 || bounds.height <= 0) return { x: 0, y: 0, zoom: 1 };
   const availWidth = Math.max(1, clip.width - 2 * padding);
   const availHeight = Math.max(1, clip.height - 2 * padding);
   const zoom = clampZoom(Math.min(availWidth / bounds.width, availHeight / bounds.height));
   return centerViewport({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }, clip, zoom);
}
