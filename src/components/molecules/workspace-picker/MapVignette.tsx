// -- Utils Imports --
import { cn } from '@/lib/utils';

/*
 * The Map card's vignette: a little parchment territory - nested contour rings with a route dashing
 * across to an X, all riding `--accent` so they tint from the card's one accent source. On hover the
 * territory eases in and up (a gentle push-in, echoing the fly-into-a-region idea) while the route draws
 * itself toward the mark. Pure 2D, theme-adaptive lines over the card base.
 */

/** Concentric contour rings suggesting elevation, drawn as offset rounded blobs. */
function Contours() {
   const rings = [
      { inset: 8, radius: 44, opacity: 0.5 },
      { inset: 22, radius: 34, opacity: 0.4 },
      { inset: 36, radius: 24, opacity: 0.3 },
      { inset: 50, radius: 14, opacity: 0.22 },
   ];
   return (
      <>
         {rings.map((ring, index) => (
            <span
               key={index}
               className="absolute border"
               style={{
                  inset: ring.inset,
                  borderColor: `rgb(var(--accent) / ${ring.opacity})`,
                  borderRadius: `${ring.radius}%`,
               }}
            />
         ))}
      </>
   );
}

export function MapVignette() {
   return (
      <div className="relative h-full w-full overflow-hidden">
         {/* The territory: contour rings that ease up and in on hover, like pushing into a region. */}
         <div
            className={cn(
               'absolute inset-6 transition-transform duration-500 ease-out',
               'group-hover:-translate-y-1 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 motion-reduce:group-hover:scale-100',
            )}
         >
            <Contours />

            {/* A dashed route sweeping toward the mark, drawing itself in on hover. */}
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden preserveAspectRatio="none">
               <path
                  d="M14 78 C 34 66, 40 48, 62 40"
                  fill="none"
                  stroke="rgb(var(--accent))"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray="4 5"
                  className="opacity-60 [stroke-dashoffset:40] transition-[stroke-dashoffset] duration-700 ease-out group-hover:[stroke-dashoffset:0] motion-reduce:transition-none"
               />
            </svg>

            {/* X marks the spot, top-right of the route. */}
            <span
               className="absolute right-[30%] top-[32%] text-lg font-bold leading-none transition-transform duration-500 group-hover:scale-110 motion-reduce:transition-none"
               style={{ color: 'rgb(var(--accent))' }}
            >
               ×
            </span>
         </div>
      </div>
   );
}
