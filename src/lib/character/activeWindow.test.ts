// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { resolveActiveWindow } from './activeWindow';

/*
 * The surface precedence, pinned. Both readers (the sidebar's action set and the page's surface
 * switch) resolve through this, so a change here moves both at once - which is the point.
 */

describe('resolveActiveWindow', () => {
   it('falls back to the main menu when nothing is active', () => {
      expect(resolveActiveWindow({ hasPdf: false, hasNote: false, hasBoard: false, hasMap: false, hasCharacter: false })).toBe('MAIN_MENU');
   });

   it('resolves the play area for a character alone', () => {
      expect(resolveActiveWindow({ hasPdf: false, hasNote: false, hasBoard: false, hasMap: false, hasCharacter: true })).toBe('PLAY_AREA');
   });

   it('puts a map over a loaded character', () => {
      expect(resolveActiveWindow({ hasPdf: false, hasNote: false, hasBoard: false, hasMap: true, hasCharacter: true })).toBe('MAP');
   });

   it('puts a board over a map and a loaded character', () => {
      expect(resolveActiveWindow({ hasPdf: false, hasNote: false, hasBoard: true, hasMap: true, hasCharacter: true })).toBe('BOARD');
   });

   it('puts a note over both a board and a loaded character', () => {
      expect(resolveActiveWindow({ hasPdf: false, hasNote: true, hasBoard: true, hasMap: true, hasCharacter: true })).toBe('NOTE');
   });

   it('puts a pdf over every other surface', () => {
      expect(resolveActiveWindow({ hasPdf: true, hasNote: true, hasBoard: true, hasMap: true, hasCharacter: true })).toBe('PDF');
   });
});
