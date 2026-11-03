// -- React Imports --
import { useCallback, useState } from 'react';

export interface UpdatedChip {
   updated: boolean;
   /** Hides the chip; the window calls it on the next pointer-down inside it. */
   clear: () => void;
}

/**
 * The transient Updated chip of a view-only window: raised when `externalChange` moves while the window is
 * view-only, so the content refreshed under the reader. An edit session sees its own reseed instead, so a
 * change while editing raises nothing.
 */
export function useUpdatedChip(externalChange: number, viewOnly: boolean): UpdatedChip {
   const [seen, setSeen] = useState(externalChange);
   const [updated, setUpdated] = useState(false);
   if (externalChange !== seen) {
      setSeen(externalChange);
      if (viewOnly) setUpdated(true);
   }
   const clear = useCallback(() => setUpdated(false), []);
   return { updated, clear };
}
