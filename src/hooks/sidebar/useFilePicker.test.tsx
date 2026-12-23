// @vitest-environment jsdom

// -- Library Imports --
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';

// -- Local Imports --
import { useFilePicker } from './useFilePicker';

// -- Type Imports --
import type { PickFile } from './useFilePicker';

/* One input serves every request, so each request has to reach its own handler and no other. */

const file = new File(['{}'], 'a.cotm');
let pickFile: PickFile;

function Host({ onReady }: { onReady: (pick: PickFile) => void }) {
   const { inputRef, onChange, pickFile: pick } = useFilePicker();
   useEffect(() => onReady(pick), [onReady, pick]);
   return <input type="file" ref={inputRef} onChange={onChange} />;
}

const input = () => document.querySelector('input')!;
const choose = (files: File[]) => fireEvent.change(input(), { target: { files } });

beforeEach(() => {
   vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
   render(<Host onReady={(pick) => { pickFile = pick; }} />);
});

afterEach(() => {
   cleanup();
   vi.restoreAllMocks();
});

describe('useFilePicker', () => {
   it('opens the input with the accept string of the request', () => {
      pickFile('.cotm', vi.fn());
      expect(input().accept).toBe('.cotm');
      pickFile('.md', vi.fn());
      expect(input().accept).toBe('.md');
      expect(HTMLInputElement.prototype.click).toHaveBeenCalledTimes(2);
   });

   it('hands the file to the handler of the last request, once', () => {
      const [first, second] = [vi.fn(), vi.fn()];
      pickFile('.cotm', first);
      pickFile('.md', second);
      choose([file]);
      choose([file]);
      expect(first).not.toHaveBeenCalled();
      expect(second.mock.calls).toEqual([[file]]);
   });

   it.each([
      ['a cancel event', () => fireEvent(input(), new Event('cancel', { bubbles: true }))],
      ['a change with no file', () => choose([])],
   ])('forgets the handler after %s', (_name, dismiss) => {
      const onPick = vi.fn();
      pickFile('.cotm', onPick);
      dismiss();
      choose([file]);
      expect(onPick).not.toHaveBeenCalled();
   });

   it('empties the input before the handler runs, so the same file can be picked again', () => {
      const cleared = vi.fn();
      Object.defineProperty(input(), 'value', { configurable: true, get: () => 'a.cotm', set: cleared });
      const clearedAtPick: number[] = [];
      for (let round = 0; round < 2; round += 1) {
         pickFile('.cotm', () => clearedAtPick.push(cleared.mock.calls.length));
         choose([file]);
      }
      expect(cleared.mock.calls).toEqual([[''], ['']]);
      expect(clearedAtPick).toEqual([1, 2]);
   });
});
