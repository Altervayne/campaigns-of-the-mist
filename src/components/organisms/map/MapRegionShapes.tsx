// -- React Imports --
import { memo, type PointerEvent as ReactPointerEvent } from 'react';

// -- Hook Imports --
import { useRegionActivation } from './useRegionActivation';

// -- Type Imports --
import type { MapDims, MapRegion, RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * The region shapes, rendered as SVG INSIDE the world-transform (level-0 coordinates), so they scale and
 * position with the map. Each shape is a UNIT primitive in a `<g translate rotate scale>` - the frozen
 * T.R.S order - so rect + ellipse render today and polygon/path/regularPolygon slot in as more `<g>`
 * children with zero pipeline change. The dashed outline uses `non-scaling-stroke` so a non-uniform
 * scaleX/scaleY never stretches the dashes. Colour rides `currentColor` (theme `--ring`). The fill is the
 * hit-target (exact to the shape, not its bbox): single-click opens the region's detail, double-click
 * enters the child. Inert while a placement/draw tool is armed.
 */

/** The SVG transform for a region's placement (frozen T.R.S order). */
function regionSvgTransform(t: RegionTransform): string {
   return `translate(${t.x} ${t.y}) rotate(${t.rotation}) scale(${t.scaleX} ${t.scaleY})`;
}

const STROKE_WIDTH = 2;
const DASH = '6 4';

/** The unit primitive for a shape, centered at the local origin. Only rect + ellipse are authored today. */
function UnitShape({ shape }: { shape: RegionShape }) {
   const common = {
      fill: 'currentColor',
      fillOpacity: 0.08,
      stroke: 'currentColor',
      strokeWidth: STROKE_WIDTH,
      strokeDasharray: DASH,
      vectorEffect: 'non-scaling-stroke' as const,
   };
   switch (shape.kind) {
      case 'rect':
         return <rect x={-0.5} y={-0.5} width={1} height={1} {...common} />;
      case 'ellipse':
         return <ellipse cx={0} cy={0} rx={0.5} ry={0.5} {...common} />;
      default:
         // regularPolygon / polygon / path are reserved; nothing authors them yet.
         return null;
   }
}

interface MapRegionShapesProps {
   regions: MapRegion[];
   dims: MapDims;
   /** When false (a placement/draw tool active), shapes are inert so a draw never opens/enters. */
   interactive: boolean;
   onOpen: (region: MapRegion) => void;
   onEnter: (region: MapRegion) => void;
}

export const MapRegionShapes = memo(function MapRegionShapes({ regions, dims, interactive, onOpen, onEnter }: MapRegionShapesProps) {
   // Keep the pointer-down from reaching the surface (which would start a pan) when clicking a shape.
   const stop = (event: ReactPointerEvent) => event.stopPropagation();
   const activation = useRegionActivation(onOpen, onEnter);

   return (
      <svg
         className="pointer-events-none absolute left-0 top-0 overflow-visible text-ring"
         width={dims.width}
         height={dims.height}
         viewBox={`0 0 ${dims.width} ${dims.height}`}
         aria-hidden
      >
         {regions.map((region) => {
            const handlers = interactive ? activation(region) : undefined;
            return (
               <g
                  key={region.id}
                  transform={regionSvgTransform(region.transform)}
                  className={interactive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}
                  onPointerDown={interactive ? stop : undefined}
                  onClick={handlers?.onClick}
                  onDoubleClick={handlers?.onDoubleClick}
               >
                  <UnitShape shape={region.shape} />
               </g>
            );
         })}
      </svg>
   );
});
