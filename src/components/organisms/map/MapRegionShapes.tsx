// -- React Imports --
import { memo, type PointerEvent as ReactPointerEvent } from 'react';

// -- Hook Imports --
import { useRegionActivation } from './useRegionActivation';

// -- Texture Imports --
import {
   REGION_DEFAULT_COLOR,
   REGION_PATTERN_INK_OPACITY,
   REGION_SOLID_FILL_OPACITY,
   patternGeometry,
   regionPatternId,
   regionPatternTilePx,
   textureNeedsPattern,
} from '@/lib/maps/regionTexture';

// -- Type Imports --
import type { MapDims, MapRegion, RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * The region shapes, rendered as SVG INSIDE the world-transform (level-0 coordinates), so they scale and
 * position with the map. Size rides the shape GEOMETRY (from the transform's scaleX/scaleY) and the enclosing
 * `<g>` carries only translate + rotate - the frozen T.R.S with scale baked in - so a `<pattern>` fill tiles
 * in square, undistorted cells even under a non-uniform region. rect + ellipse render today; polygon/path/
 * regularPolygon slot in as more cases. The dashed outline uses `non-scaling-stroke` so it stays crisp at any
 * zoom. Colour + texture are content: the fill is a tinted pattern (or a translucent solid, or nothing for
 * `none`); the outline picks up the region colour, falling back to the theme ring. The shape is the exact
 * hit-target: single-click opens the region's detail, double-click enters the child. Inert while a tool is armed.
 */

/** The SVG transform for a region's placement: translate + rotate only (scale is baked into the geometry). */
function regionPlacement(t: RegionTransform): string {
   return `translate(${t.x} ${t.y}) rotate(${t.rotation})`;
}

const STROKE_WIDTH = 2;
const DASH = '6 4';

/** A region's fill: a pattern url, a translucent solid, or none. */
function regionFill(region: MapRegion): { fill: string; fillOpacity: number } {
   const texture = region.texture ?? 'none';
   if (textureNeedsPattern(texture)) return { fill: `url(#${regionPatternId(region.id, texture, region.textureScale)})`, fillOpacity: 1 };
   if (texture === 'solid') return { fill: region.color ?? REGION_DEFAULT_COLOR, fillOpacity: REGION_SOLID_FILL_OPACITY };
   return { fill: 'none', fillOpacity: 0 };
}

/** The sized shape for a region, centered at the local origin (size from the transform's scale). rect + ellipse today. */
function RegionShapeEl({ shape, transform, region, interactive, selected }: { shape: RegionShape; transform: RegionTransform; region: MapRegion; interactive: boolean; selected: boolean }) {
   const w = transform.scaleX;
   const h = transform.scaleY;
   const { fill, fillOpacity } = regionFill(region);
   const common = {
      fill,
      fillOpacity,
      // A selected region wears a solid, thicker highlight in the theme ring; otherwise its dashed colour outline.
      stroke: selected ? 'rgb(var(--ring))' : (region.color ?? REGION_DEFAULT_COLOR),
      strokeWidth: selected ? STROKE_WIDTH + 1 : STROKE_WIDTH,
      strokeDasharray: selected ? undefined : DASH,
      vectorEffect: 'non-scaling-stroke' as const,
      // The interior is the hit-target even when unfilled; inert when a tool is armed.
      pointerEvents: (interactive ? 'all' : 'none') as 'all' | 'none',
   };
   switch (shape.kind) {
      case 'rect':
         return <rect x={-w / 2} y={-h / 2} width={w} height={h} {...common} />;
      case 'ellipse':
         return <ellipse cx={0} cy={0} rx={w / 2} ry={h / 2} {...common} />;
      default:
         // regularPolygon / polygon / path are reserved; nothing authors them yet.
         return null;
   }
}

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
   /** When false (a placement/draw tool active), shapes are inert so a draw never opens/enters. */
   interactive: boolean;
   /** The select tool is active: a click selects the region instead of opening/entering it. */
   selecting: boolean;
   /** The currently-selected region id (a highlight), or `null`. */
   selectedId: string | null;
   onSelect: (region: MapRegion) => void;
   onOpen: (region: MapRegion) => void;
   onEnter: (region: MapRegion) => void;
}

export const MapRegionShapes = memo(function MapRegionShapes({ regions, dims, interactive, selecting, selectedId, onSelect, onOpen, onEnter }: MapRegionShapesProps) {
   // Keep the pointer-down from reaching the surface (which would start a pan) when clicking a shape.
   const stop = (event: ReactPointerEvent) => event.stopPropagation();
   const activation = useRegionActivation(onOpen, onEnter);
   const textured = regions.filter((region) => textureNeedsPattern(region.texture));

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
            // Select tool: a click selects. Otherwise: single-click opens, double-click enters.
            const handlers = !interactive ? undefined : selecting ? { onClick: () => onSelect(region), onDoubleClick: undefined } : activation(region);
            return (
               <g
                  key={region.id}
                  transform={regionPlacement(region.transform)}
                  className={interactive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}
                  onPointerDown={interactive ? stop : undefined}
                  onClick={handlers?.onClick}
                  onDoubleClick={handlers?.onDoubleClick}
               >
                  <RegionShapeEl shape={region.shape} transform={region.transform} region={region} interactive={interactive} selected={selectedId === region.id} />
               </g>
            );
         })}
      </svg>
   );
});
