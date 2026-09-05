// -- React Imports --
import { memo } from 'react';

// -- Component Imports --
import { MapRegionShape } from './MapRegionShape';

// -- Texture Imports --
import {
   REGION_DEFAULT_COLOR,
   REGION_PATTERN_INK_OPACITY,
   patternGeometry,
   regionPatternId,
   regionPatternTilePx,
   textureNeedsPattern,
} from '@/lib/maps/regionTexture';

// -- Type Imports --
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { MapDims, MapRegion } from '@/lib/types/map';

/*
 * The region shapes layer: an SVG canvas INSIDE the world-transform (level-0 coordinates) holding one
 * `<MapRegionShape>` per region plus a shared `<defs>` of tinted `<pattern>` fills (one per textured region,
 * unique ids, no leak). The dashed outline uses `non-scaling-stroke` so it stays crisp at any zoom. Colour +
 * texture are content; the outline picks up the region colour, falling back to the theme ring.
 */

/** The `<pattern>` def for one textured region, tinted by its colour and tiled in square level-0 cells. */
function RegionPatternDef({ region }: { region: MapRegion }) {
   const texture = region.texture ?? 'none';
   const geometry = patternGeometry(texture);
   if (!geometry) return null;
   const tile = regionPatternTilePx(region.textureScale);
   const ink = region.color ?? REGION_DEFAULT_COLOR;
   return (
      <pattern id={regionPatternId(region.id, texture, region.textureScale)} patternUnits="userSpaceOnUse" width={tile} height={tile}>
         {geometry.lines.map((line, i) => (
            <line
               key={`l${i}`}
               x1={line.x1 * tile}
               y1={line.y1 * tile}
               x2={line.x2 * tile}
               y2={line.y2 * tile}
               stroke={ink}
               strokeOpacity={REGION_PATTERN_INK_OPACITY}
               strokeWidth={geometry.strokeWidth * tile}
               strokeLinecap="round"
            />
         ))}
         {geometry.dots.map((dot, i) => (
            <circle key={`d${i}`} cx={dot.cx * tile} cy={dot.cy * tile} r={dot.r * tile} fill={ink} fillOpacity={REGION_PATTERN_INK_OPACITY} />
         ))}
      </pattern>
   );
}

interface MapRegionShapesProps {
   regions: MapRegion[];
   dims: MapDims;
   /** Live camera zoom, forwarded so a select-tool drag converts screen deltas to world deltas. */
   zoom: number;
   /** When false (a creation/calibrate tool active), shapes are inert so the tool's gesture never selects/enters. */
   interactive: boolean;
   /** When false (the locked View mode), a press can still select/open/enter but never drags the region. */
   editable: boolean;
   /** The currently-selected region id (a highlight), or `null`. */
   selectedId: string | null;
   /** Region ids excluded by the legend tag filter (via the `mapLocation` join). */
   excludedPlaceIds: ReadonlySet<string>;
   /** How an excluded region renders: faded-but-interactive, or not rendered at all. */
   filterMode: 'dim' | 'hide';
   onSelect: (region: MapRegion) => void;
   onOpenDetails: (region: MapRegion) => void;
   onContextMenu: (region: MapRegion, event: ReactMouseEvent) => void;
   onMove: (id: string, x: number, y: number) => void;
}

export const MapRegionShapes = memo(function MapRegionShapes({ regions, dims, zoom, interactive, editable, selectedId, excludedPlaceIds, filterMode, onSelect, onOpenDetails, onContextMenu, onMove }: MapRegionShapesProps) {
   // Hide mode drops excluded regions entirely; dim mode keeps them (faded, still enterable/openable).
   const hidden = (id: string): boolean => filterMode === 'hide' && excludedPlaceIds.has(id);
   const textured = regions.filter((region) => textureNeedsPattern(region.texture) && !hidden(region.id));

   return (
      <svg
         className="pointer-events-none absolute left-0 top-0 overflow-visible text-ring"
         width={dims.width}
         height={dims.height}
         viewBox={`0 0 ${dims.width} ${dims.height}`}
         aria-hidden
      >
         {/* One shared defs block: a tinted pattern per currently-shown textured region (unique ids, no leak). */}
         {textured.length ? (
            <defs>
               {textured.map((region) => (
                  <RegionPatternDef key={region.id} region={region} />
               ))}
            </defs>
         ) : null}

         {regions.map((region) => {
            if (hidden(region.id)) return null;
            return (
               <MapRegionShape
                  key={region.id}
                  region={region}
                  zoom={zoom}
                  interactive={interactive}
                  editable={editable}
                  selected={selectedId === region.id}
                  dimmed={excludedPlaceIds.has(region.id)}
                  onSelect={onSelect}
                  onOpenDetails={onOpenDetails}
                  onContextMenu={onContextMenu}
                  onMove={onMove}
               />
            );
         })}
      </svg>
   );
});
