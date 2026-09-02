// -- Local Imports --
import { hashBytes } from '@/lib/assets/processImage';

// -- Type Imports --
import type { MapDims } from '@/lib/types/map';

/*
 * Decodes an imported image file into the parts a map node needs, WITHOUT touching storage. Unlike the
 * image pipeline's `processImage`, this never downscales or re-encodes - a battlemap keeps its full
 * resolution and original bytes are content-addressed as-is. The caller (the map store) hands the
 * result to `setMapImage`, which owns the Dexie write.
 */

/** The measured, content-addressed pieces of an imported map image. */
export interface DecodedMapImage {
   /** SHA-256 of the raw bytes, as a hex string. */
   hash: string;
   /** The original file bytes, stored unmodified. */
   blob: Blob;
   /** The file's MIME type. */
   mime: string;
   /** Natural pixel dimensions. */
   dims: MapDims;
}

/**
 * Reads `file`, measures its natural dimensions, and hashes its bytes. Accepts a bare `Blob` too (the
 * assembly bake hands in a canvas blob with no filename). Throws if the bytes are not a decodable image,
 * so a bad file surfaces before anything is stored.
 */
export async function decodeMapImage(file: Blob): Promise<DecodedMapImage> {
   const bitmap = await createImageBitmap(file);
   const dims: MapDims = { width: bitmap.width, height: bitmap.height };
   bitmap.close();
   const hash = await hashBytes(await file.arrayBuffer());
   return { hash, blob: file, mime: file.type || 'image/*', dims };
}
