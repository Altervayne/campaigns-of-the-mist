import type { CSSProperties } from 'react';

/*
 * The Map card's vignette: an unfolded paper map that won't lie flat. The sheet is a 3x2 grid of paper
 * panels that HINGE at the shared crease edges - columns fold back about the vertical creases, rows about the
 * horizontal one - so the folds bend exactly on the creases and the panels stay welded (no gaps). No outer
 * frame, so the folded silhouette shows its own jagged edges. Parchment is the app's `--paper-*` tokens
 * (matching the note surface and PDF pages); ocean/land are fixed art tones; the route + X are red so they
 * read against the parchment. On hover the sheet eases up and in while the route draws toward the X.
 */

const INK = 'rgb(84 62 34 / 0.5)';
const OCEAN = 'rgb(96 132 148 / 0.26)';
const OCEAN_LINE = 'rgb(96 132 148 / 0.5)';
const LAND = '#cdbb8d';
const LAND_HI = '#d8c89e';
const ROUTE = '#c0392b';
const MARK = '#c23b28';

// Hinge angles: columns fold back about the vertical creases, rows about the horizontal crease.
const COL_RY = [17, 0, -17]; // by column (outer columns hinge back, centre flat)
const ROW_RX = [-9, 9]; // by row (top/bottom hinge at the horizontal crease)

/** The whole map printed on paper (parchment + ocean + continent + grid + margin), sliced per panel. */
function MapSheetStatic() {
   return (
      <svg viewBox="0 0 100 62" preserveAspectRatio="none" className="h-full w-full">
         <rect x="4" y="4" width="92" height="54" fill={OCEAN} />
         <g stroke={OCEAN_LINE} strokeWidth="0.4" strokeLinecap="round" fill="none" opacity="0.7">
            <path d="M10 50 q 4 -2 8 0 t 8 0" />
            <path d="M72 51 q 4 -2 8 0 t 8 0" />
            <path d="M14 12 q 4 -2 8 0 t 8 0" />
         </g>
         <path
            d="M31 15 C 44 9, 59 11, 71 19 C 83 27, 81 37, 73 44 C 65 51, 50 53, 40 47 C 31 42, 25 40, 25 32 C 25 24, 23 21, 31 15 Z"
            fill={LAND}
            stroke={INK}
            strokeWidth="0.6"
         />
         <path d="M35 19 C 46 14, 57 16, 67 22" fill="none" stroke={LAND_HI} strokeWidth="1" strokeLinecap="round" opacity="0.7" />
         <g stroke={INK} strokeWidth="0.25" opacity="0.4">
            {[12.5, 25, 37.5, 50, 62.5, 75, 87.5].map((x) => (
               <line key={`c${x}`} x1={x} y1="4" x2={x} y2="58" />
            ))}
            {[10.3, 20.6, 31, 41.3, 51.6].map((y) => (
               <line key={`r${y}`} x1="4" y1={y} x2="96" y2={y} />
            ))}
         </g>
         <rect x="2.5" y="2.5" width="95" height="57" fill="none" stroke={INK} strokeWidth="0.6" />
         <rect x="4" y="4" width="92" height="54" fill="none" stroke={INK} strokeWidth="0.3" opacity="0.6" />
      </svg>
   );
}

/** One panel: a paper tile hinged at the horizontal crease, clipping its slice of the full map. */
function FoldPanel({ col, row }: { col: number; row: number }) {
   return (
      <div
         className="absolute overflow-hidden bg-paper-background"
         style={{
            left: 0,
            top: `${row * 50}%`,
            width: '100%',
            height: '50%',
            transformOrigin: row === 0 ? '50% 100%' : '50% 0%', // hinge on the horizontal crease
            transform: `rotateX(${ROW_RX[row]}deg)`,
            boxShadow: '0 3px 10px rgb(0 0 0 / 0.3), inset 0 0 10px rgb(60 44 22 / 0.12)',
         }}
      >
         <div className="absolute" style={{ left: `${-col * 100}%`, top: `${-row * 100}%`, width: '300%', height: '200%' }}>
            <MapSheetStatic />
         </div>
      </div>
   );
}

/** One column: its two panels, hinged as a unit at the vertical crease it shares with the centre. */
function FoldColumn({ col }: { col: number }) {
   return (
      <div
         className="absolute"
         style={{
            left: `${(col * 100) / 3}%`,
            top: 0,
            width: `${100 / 3}%`,
            height: '100%',
            transformOrigin: col === 0 ? '100% 50%' : col === 2 ? '0% 50%' : '50% 50%', // hinge on the vertical crease
            transform: `rotateY(${COL_RY[col]}deg)`,
            transformStyle: 'preserve-3d',
         }}
      >
         <FoldPanel col={col} row={0} />
         <FoldPanel col={col} row={1} />
      </div>
   );
}

export function MapVignette() {
   return (
      <div className="relative h-full w-full overflow-hidden">
         {/* The map: no frame, easing up and in on hover like pushing into a region. */}
         <div className="absolute inset-5 transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 motion-reduce:group-hover:scale-100">
            {/* Folded panels live in their own 3D stage so the flat overlays below aren't caught in 3D sorting. */}
            <div className="absolute inset-0" style={{ perspective: '720px', transformStyle: 'preserve-3d' }}>
               <FoldColumn col={0} />
               <FoldColumn col={1} />
               <FoldColumn col={2} />
            </div>

            {/* Crease seams: a shadow line beside a highlight at each fold line. */}
            <svg viewBox="0 0 100 62" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
               <g stroke="rgb(40 28 14 / 0.28)" strokeWidth="0.5">
                  <line x1="33.33" y1="0" x2="33.33" y2="62" />
                  <line x1="66.66" y1="0" x2="66.66" y2="62" />
                  <line x1="0" y1="31" x2="100" y2="31" />
               </g>
               <g stroke="rgb(255 255 255 / 0.2)" strokeWidth="0.5">
                  <line x1="33.83" y1="0" x2="33.83" y2="62" />
                  <line x1="67.16" y1="0" x2="67.16" y2="62" />
                  <line x1="0" y1="31.5" x2="100" y2="31.5" />
               </g>
            </svg>

            {/* Route + start marker, red so it reads on parchment; draws itself toward the X on hover. */}
            <svg viewBox="0 0 100 62" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
               <defs>
                  <mask id="mv-route" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="62">
                     <rect
                        x="0"
                        y="0"
                        width="100"
                        height="62"
                        fill="white"
                        style={{ transformBox: 'fill-box', transformOrigin: 'left' } as CSSProperties}
                        className="[transform:scaleX(0)] transition-transform delay-100 duration-[1100ms] ease-out group-hover:[transform:scaleX(1)] motion-reduce:transition-none motion-reduce:[transform:scaleX(1)]"
                     />
                  </mask>
               </defs>
               <circle cx="16" cy="52" r="1.5" fill={ROUTE} />
               <path
                  d="M16 52 C 28 46, 30 38, 40 36 C 50 34, 52 30, 58 30"
                  fill="none"
                  stroke={ROUTE}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeDasharray="2.5 3"
                  mask="url(#mv-route)"
               />
            </svg>

            {/* X marks the spot, punching in a touch on hover. */}
            <span
               className="absolute left-[58%] top-[48%] -translate-x-1/2 -translate-y-1/2 text-xl font-black leading-none transition-transform duration-500 group-hover:scale-110 motion-reduce:transition-none"
               style={{ color: MARK, textShadow: '0 1px 1px rgb(0 0 0 / 0.25)' }}
               aria-hidden
            >
               ×
            </span>
         </div>
      </div>
   );
}
