// -- React Imports --
import { useEffect, useState } from 'react';

/** Matches the `cotm-window-flash` animation length in global.css. */
const FLASH_DURATION_MS = 1800;

/**
 * One-shot attention ring for a floating window. Each new nonce plays the ring once; the returned class
 * alternates between two keyframe names by nonce parity so a repeat flash restarts while the class is still
 * applied. Undefined when idle.
 */
export function useWindowFlash(nonce: number | undefined): string | undefined {
   const [expired, setExpired] = useState<number | undefined>(undefined);

   useEffect(() => {
      if (!nonce) return;
      const timer = setTimeout(() => setExpired(nonce), FLASH_DURATION_MS);
      return () => clearTimeout(timer);
   }, [nonce]);

   if (!nonce || expired === nonce) return undefined;
   return nonce % 2 === 0 ? 'cotm-window-flash cotm-window-flash-alt' : 'cotm-window-flash';
}
