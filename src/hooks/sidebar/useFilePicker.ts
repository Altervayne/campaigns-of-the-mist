// -- React Imports --
import { useCallback, useRef } from 'react';

// -- Type Imports --
import type { ChangeEvent } from 'react';

/** Opens the picker for `accept` and hands the chosen file to `onPick`. */
export type PickFile = (accept: string, onPick: (file: File) => void) => void;

/**
 * One hidden file input shared by every command that asks for a file. Its `accept` and handler are set per
 * request, and a handler answers one pick at most. Render `<input type="file" ref={inputRef} onChange={onChange} />`
 * where it stays mounted.
 */
export function useFilePicker() {
   const inputRef = useRef<HTMLInputElement>(null);
   const onPickRef = useRef<((file: File) => void) | null>(null);

   const pickFile = useCallback<PickFile>((accept, onPick) => {
      const input = inputRef.current;
      if (!input) return;
      input.accept = accept;
      input.oncancel = () => { onPickRef.current = null; };
      onPickRef.current = onPick;
      input.click();
   }, []);

   const onChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      const onPick = onPickRef.current;
      onPickRef.current = null;
      // An input that still holds a file reports no change when the same one is picked again.
      event.target.value = '';
      if (file) onPick?.(file);
   }, []);

   return { inputRef, onChange, pickFile };
}
