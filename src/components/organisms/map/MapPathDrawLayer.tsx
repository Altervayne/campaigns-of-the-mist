// -- Chrome Imports --
import { MAP_OVERLAY_CASING, MAP_OVERLAY_CASING_WIDTH, MAP_OVERLAY_CORE, MAP_OVERLAY_CORE_WIDTH } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { DrawPoint } from './useMapPathDraw';

/*
 * The path-draw preview: the in-progress route over the surface (screen-space overlay projected from world
 * points, so it stays crisp at any zoom). A casing/core polyline through the placed vertices with a dashed
 * rubber-band tail to the cursor, plus vertex dots. Ephemeral - the committed route renders in MapPathsLayer.
 */

export function MapPathDrawLayer({ points, cursor, viewport }: { points: DrawPoint[]; cursor: DrawPoint | null; viewport: Viewport }) {
   if (points.length === 0) return null;

   const toScreen = (point: DrawPoint) => ({ x: viewport.x + point.x * viewport.zoom, y: viewport.y + point.y * viewport.zoom });
   // The vertex chain, plus the live rubber-band end to the cursor.
   const chain = cursor ? [...points, cursor] : points;
   const screen = chain.map(toScreen);
   const tail = !!cursor;

   return (
      <div className="pointer-events-none absolute inset-0 z-20">
         <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {/* Casing pass: a wide white halo under every segment, so the run reads over a dark map. */}
            {screen.slice(1).map((point, index) => (
               <line
                  key={`casing-${index}`}
                  x1={screen[index].x}
                  y1={screen[index].y}
                  x2={point.x}
                  y2={point.y}
                  stroke={MAP_OVERLAY_CASING}
                  strokeWidth={MAP_OVERLAY_CASING_WIDTH}
                  strokeLinecap="round"
                  strokeDasharray={tail && index === screen.length - 2 ? '5 4' : undefined}
               />
            ))}
            {/* Core pass: the gold line on top; the live tail stays dashed. */}
            {screen.slice(1).map((point, index) => (
               <line
                  key={`core-${index}`}
                  x1={screen[index].x}
                  y1={screen[index].y}
                  x2={point.x}
                  y2={point.y}
                  stroke={MAP_OVERLAY_CORE}
                  strokeWidth={MAP_OVERLAY_CORE_WIDTH}
                  strokeLinecap="round"
                  strokeDasharray={tail && index === screen.length - 2 ? '5 4' : undefined}
               />
            ))}
            {/* Vertices: a gold dot ringed in white, so each reads on any background. */}
            {points.map((point, index) => {
               const screenPoint = toScreen(point);
               return <circle key={index} cx={screenPoint.x} cy={screenPoint.y} r={3.5} fill={MAP_OVERLAY_CORE} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />;
            })}
         </svg>
      </div>
   );
}
