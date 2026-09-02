// -- Local Imports --
import { assemblyBounds, layerBox } from './mapAssembly';

// -- Type Imports --
import type { AssemblyImage } from '@/lib/types/map';

/*
 * Composites an assembly's source layers into one raster on an offscreen canvas. The canvas is sized to the
 * union bounds; every layer is translated so the bounds top-left is the origin, then drawn at its scale and
 * rotation (about the box center). The result is a PNG blob the caller feeds through the normal map-import
 * path (decode -> store -> set node image -> tile if oversized). Main-thread canvas is fine for a one-shot
 * bake. Throws on an empty assembly or a canvas that cannot encode.
 */

/** Composites `images` (drawn low-to-high z) into a PNG blob, resolving each layer's bytes via `loadBlob`. */
export async function compositeAssembly(
   images: AssemblyImage[],
   loadBlob: (hash: string) => Promise<Blob | undefined>,
): Promise<Blob> {
   const bounds = assemblyBounds(images);
   if (!bounds) throw new Error('Cannot bake an empty assembly');

   const canvas = document.createElement('canvas');
   canvas.width = Math.max(1, Math.round(bounds.width));
   canvas.height = Math.max(1, Math.round(bounds.height));
   const ctx = canvas.getContext('2d');
   if (!ctx) throw new Error('Canvas 2D context unavailable');

   // Low z first so higher layers paint on top.
   const ordered = [...images].sort((a, b) => a.z - b.z);
   for (const image of ordered) {
      const blob = await loadBlob(image.assetHash);
      if (!blob) continue; // a missing source is skipped rather than aborting the whole bake
      const bitmap = await createImageBitmap(blob);
      const box = layerBox(image);
      const centerX = box.x + box.width / 2 - bounds.x;
      const centerY = box.y + box.height / 2 - bounds.y;
      ctx.save();
      ctx.translate(centerX, centerY);
      if (image.rotation) ctx.rotate((image.rotation * Math.PI) / 180);
      ctx.drawImage(bitmap, -box.width / 2, -box.height / 2, box.width, box.height);
      ctx.restore();
      bitmap.close();
   }

   const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
   if (!blob) throw new Error('Failed to encode the composited image');
   return blob;
}
