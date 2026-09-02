// -- Chrome Imports --
import { MAP_OVERLAY_CASING, MAP_OVERLAY_CASING_WIDTH, MAP_OVERLAY_CORE, MAP_OVERLAY_CORE_WIDTH } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { PolyDrawPoint } from './useMapRegionPolyDraw';

/*
 * The freeform-region draw preview: the in-progress ring over the surface (screen-space overlay projected from
 * world points, so it stays crisp at any zoom). A casing/core polyline through the placed vertices, a dashed
 * rubber-band tail to the cursor, and a dashed closing segment back to the first vertex once a triangle is
 * possible. The first vertex reads larger as the close target. Ephemeral - the committed region renders in
 * MapRegionShapes.
 */

/** Once the ring can close (>= 3 vertices), the first vertex reads as an enlarged close target. */
const CLOSE_TARGET_RADIUS = 5;
const VERTEX_RADIUS = 3.5;

export function MapRegionPolyDrawLayer({ points, cursor, viewport }: { points: PolyDrawPoint[]; cursor: PolyDrawPoint | null; viewport: Viewport }) {
   if (points.length === 0) return null;

   const toScreen = (point: PolyDrawPoint) => ({ x: viewport.x + point.x * viewport.zoom, y: viewport.y + point.y * viewport.zoom });
   // The vertex chain, plus the live rubber-band end to the cursor.
   const chain = cursor ? [...points, cursor] : points;
   const screen = chain.map(toScreen);
   const tail = !!cursor;
   const canClose = points.length >= 3;
   const firstScreen = toScreen(points[0]);
   const lastScreen = screen[screen.length - 1];

   return (
      <div className="pointer-events-none absolute inset-0 z-20">
         <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {/* Casing pass: a wide white halo under every segment, so the ring reads over a dark map. */}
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
            {/* Closing segment (casing): a dashed hint from the working end back to the first vertex. */}
            {canClose ? (
               <line x1={lastScreen.x} y1={lastScreen.y} x2={firstScreen.x} y2={firstScreen.y} stroke={MAP_OVERLAY_CASING} strokeWidth={MAP_OVERLAY_CASING_WIDTH} strokeLinecap="round" strokeDasharray="4 5" />
            ) : null}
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
            {canClose ? (
               <line x1={lastScreen.x} y1={lastScreen.y} x2={firstScreen.x} y2={firstScreen.y} stroke={MAP_OVERLAY_CORE} strokeWidth={MAP_OVERLAY_CORE_WIDTH} strokeLinecap="round" strokeDasharray="4 5" />
            ) : null}
            {/* Vertices: a gold dot ringed in white; the first reads larger as the close target once the ring can close. */}
            {points.map((point, index) => {
               const screenPoint = toScreen(point);
               const radius = index === 0 && canClose ? CLOSE_TARGET_RADIUS : VERTEX_RADIUS;
               return <circle key={index} cx={screenPoint.x} cy={screenPoint.y} r={radius} fill={MAP_OVERLAY_CORE} stroke={MAP_OVERLAY_CASING} strokeWidth={1.5} />;
            })}
         </svg>
      </div>
   );
}
