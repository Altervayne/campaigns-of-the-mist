// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Local Imports --
import { crestMask } from './mistPaths';

/*
 * A stack of drifting crests. Each is brightest at its edge and thins below it, which reads as mist rather
 * than water, and blurred back crests separate near from far. The colour is `currentColor`; only the
 * transform animates, and reduced motion holds the first frame through `data-mist-anim`.
 */

export interface MistLayer {
   /** Opacity at the crest and below it, 0 to 1. */
   edge: number;
   rest: number;
   /** Distance from the top of the bank, in px. */
   top: number;
   /** Height of the crest zone, in px. */
   rise: number;
   /** Time to drift one period. */
   seconds: number;
   blur?: number;
}

interface MistBankProps {
   /** Picks the crest shapes. */
   seed: number;
   /** Back to front. */
   layers: readonly MistLayer[];
   /** Distance over which a crest thins from `edge` to `rest`, in px. */
   fade: number;
   className?: string;
}

const tint = (alpha: number) => `color-mix(in srgb, currentColor ${(alpha * 100).toFixed(1)}%, transparent)`;

export function MistBank({ seed, layers, fade, className }: MistBankProps) {
   return (
      <div aria-hidden className={cn('pointer-events-none absolute inset-0 overflow-hidden text-haze', className)}>
         {layers.map(({ edge, rest, top, rise, seconds, blur }, i) => (
            // Two periods, never narrower than drawn so a slim pane keeps gentle swells, and wide enough that a
            // blurred side edge never drifts into view.
            <span
               key={i}
               data-mist-anim
               className="absolute -bottom-6 -left-4 w-[max(calc(200%+4rem),150rem)] motion-safe:will-change-transform"
               style={{
                  top,
                  animation: `cotm-mist-roll ${seconds}s linear infinite${i % 2 ? ' reverse' : ''}`,
                  filter: blur ? `blur(${blur}px)` : undefined,
               }}
            >
               <span
                  className="absolute inset-0"
                  style={{ ...crestMask(seed + i * 1.7, rise), background: `linear-gradient(${tint(edge)} ${rise * 0.1}px, ${tint(rest)} ${rise + fade}px)` }}
               />
            </span>
         ))}
      </div>
   );
}
