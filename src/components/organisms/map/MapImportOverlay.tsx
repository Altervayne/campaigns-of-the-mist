// -- Component Imports --
import { MistSpinner } from '@/components/molecules/MistSpinner';
import { MapLoadingQuips } from './MapLoadingQuips';

/*
 * The import overlay: a scrim over the surface while an image is decoded and stored, with the bespoke
 * mist loader and a rotating cartographer's caption. A large battlemap can take a moment, so the wait
 * reads as active work rather than a frozen screen.
 */

export function MapImportOverlay() {
   return (
      <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-background/80 text-foreground backdrop-blur-sm">
         <MistSpinner variant="logo" size={72} />
         <MapLoadingQuips />
      </div>
   );
}
