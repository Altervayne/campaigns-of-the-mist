// -- React Imports --
import { useCallback, useEffect, useRef, useState } from 'react';

// -- Utils Imports --
import { registerBufferedEdit } from '@/lib/save/bufferedEdits';

// -- Type Imports --
import type { BufferedEditOptions } from '@/lib/save/bufferedEdits';

/**
 * Lets a save of everything commit a draft this field otherwise commits on blur. The commit runs while the
 * field stays mounted, so it must be dirty-guarded and leave the draft as typed.
 */
export function useBufferedEdit(commit: () => void, { leading = false }: BufferedEditOptions = {}): void {
   const ref = useRef(commit);
   useEffect(() => { ref.current = commit; });
   useEffect(() => registerBufferedEdit(() => ref.current(), { leading }), [leading]);
}

/**
 * Whether a draft was edited since it last matched the stored value, and the call that marks an edit. For a draft
 * that does not follow the store: one that is only behind a change made elsewhere must not be written back.
 */
export function useDraftEdited(draft: string, stored: string): [boolean, () => void] {
   const [edited, setEdited] = useState(false);
   if (edited && draft === stored) setEdited(false);
   return [edited, useCallback(() => setEdited(true), [])];
}
