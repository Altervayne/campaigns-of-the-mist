// -- Component Imports --
import { RegionTextureSwatch } from './RegionTextureSwatch';

// -- Texture Imports --
import { REGION_TEXTURES, REGION_DEFAULT_COLOR } from '@/lib/maps/regionTexture';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { RegionTexture } from '@/lib/types/map';

/*
 * A grid of texture swatches, previewed in the region's current colour, including the `none` (outline-only)
 * option. Picking one applies it live. Presentational: the parent owns the value.
 */

interface RegionTexturePickerProps {
   value: RegionTexture;
   /** The region's colour, so each swatch previews in the real tint (falls back to the theme ring). */
   color: string | undefined;
   /** The region's texture scale, so each swatch previews at the chosen coarseness. */
   scale?: number;
   onPick: (texture: RegionTexture) => void;
}

export function RegionTexturePicker({ value, color, scale, onPick }: RegionTexturePickerProps) {
   const ink = color ?? REGION_DEFAULT_COLOR;
   return (
      <div className="grid grid-cols-4 gap-1.5">
         {REGION_TEXTURES.map((texture) => (
            <button
               key={texture}
               type="button"
               onClick={() => onPick(texture)}
               aria-pressed={value === texture}
               className={cn(
                  'flex items-center justify-center rounded-md border p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  value === texture ? 'border-ring bg-accent' : 'border-border hover:bg-accent',
               )}
            >
               <RegionTextureSwatch texture={texture} color={ink} size={40} scale={scale} />
            </button>
         ))}
      </div>
   );
}
