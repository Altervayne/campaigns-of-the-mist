// -- Testing Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { canHostElementWindows } from './elementWindowGate';

describe('canHostElementWindows', () => {
   it('needs the desktop regime and at least 1024px', () => {
      expect(canHostElementWindows('desktop', 1024)).toBe(true);
      expect(canHostElementWindows('desktop', 1023)).toBe(false);
      expect(canHostElementWindows('mobile', 1600)).toBe(false);
   });
});
