// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Local Imports --
import { MistBank } from './MistBank';
import type { MistLayer } from './MistBank';

/*
 * The ground of an empty place. The crest moves in a strip of its own and the fog below it is one flat tone,
 * so nothing drifts behind text.
 */

const CREST: readonly MistLayer[] = [
   { edge: 0.5, rest: 0.5, top: 0, rise: 42, seconds: 240, blur: 3 },
   { edge: 1, rest: 1, top: 12, rise: 30, seconds: 320 },
];

export function MistGround({ className }: { className?: string }) {
   return (
      <div aria-hidden className={cn('pointer-events-none', className)}>
         <div className="relative h-12">
            <MistBank seed={3} layers={CREST} fade={0} className="text-fog" />
         </div>
         <div className="-mt-px h-8 bg-fog" />
      </div>
   );
}
