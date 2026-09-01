// -- React Imports --
import { useId } from 'react';

// -- Texture Imports --
import { REGION_PATTERN_INK_OPACITY, REGION_SOLID_FILL_OPACITY, clampTextureScale, patternGeometry } from '@/lib/maps/regionTexture';

// -- Type Imports --
import type { RegionTexture } from '@/lib/types/map';

/*
 * A small preview of a region fill: the SAME pattern geometry the map uses, tinted by `color` and sized by
 * `scale` (so the picker previews the chosen coarseness), filling a rounded box. `none` shows an empty
 * outlined box; `solid` a translucent fill. A local unique pattern id keeps two swatches from colliding.
 * Presentational.
 */

/** Base tile edge (px) within the swatch; a few tiles read as the texture without looking busy. */
const SWATCH_TILE = 10;

export function RegionTextureSwatch({ texture, color, size = 40, scale }: { texture: RegionTexture; color: string; size?: number; scale?: number }) {
   const patternId = useId();
   const geometry = patternGeometry(texture);
   const tile = SWATCH_TILE * clampTextureScale(scale);

   return (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="text-ring" aria-hidden>
         {geometry ? (
            <defs>
               <pattern id={patternId} patternUnits="userSpaceOnUse" width={tile} height={tile}>
                  {geometry.lines.map((line, i) => (
                     <line
                        key={`l${i}`}
                        x1={line.x1 * tile}
                        y1={line.y1 * tile}
                        x2={line.x2 * tile}
                        y2={line.y2 * tile}
                        stroke={color}
                        strokeOpacity={REGION_PATTERN_INK_OPACITY}
                        strokeWidth={geometry.strokeWidth * tile}
                        strokeLinecap="round"
                     />
                  ))}
                  {geometry.dots.map((dot, i) => (
                     <circle key={`d${i}`} cx={dot.cx * tile} cy={dot.cy * tile} r={dot.r * tile} fill={color} fillOpacity={REGION_PATTERN_INK_OPACITY} />
                  ))}
               </pattern>
            </defs>
         ) : null}
         <rect
            x={1}
            y={1}
            width={size - 2}
            height={size - 2}
            rx={4}
            fill={geometry ? `url(#${patternId})` : texture === 'solid' ? color : 'none'}
            fillOpacity={texture === 'solid' ? REGION_SOLID_FILL_OPACITY : 1}
            stroke={color}
            strokeWidth={1.5}
         />
      </svg>
   );
}
