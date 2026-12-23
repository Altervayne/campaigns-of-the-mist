// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { getOrCreateInstance, disposeInstance, setActiveInstance } from '@/lib/character/characterStoreRegistry';
import { disposeNoteInstance, getOrCreateNoteInstance } from '@/lib/notes/noteStoreRegistry';
import { disposePdfInstance, getOrCreatePdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { restoreActivePointers } from '@/lib/character/tabManagerStore';
import { canRedoActiveContext, canUndoActiveContext, redoActiveContext, undoActiveContext } from './undoRouting';
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';

/* Undo over the real stores, routed by the pointers a tab switch sets. */

const character = () => getOrCreateInstance('char-1');
const statuses = () => character().getState().character!.trackers.statuses.length;

beforeEach(() => {
   character().getState().actions.createCharacter('LEGENDS');
   character().getState().actions.addStatus('bleeding');
   useAppGeneralStateStore.setState({ lastModifiedStore: null, isDrawerOpen: false });
});

afterEach(() => {
   restoreActivePointers(null);
   disposeInstance('char-1');
   disposeNoteInstance('note-1');
   disposePdfInstance('pdf-1');
});

describe('undo routing over the real kinds', () => {
   it('walks the active character', () => {
      restoreActivePointers({ id: 'char-1', type: 'character' });
      undoActiveContext();
      expect(statuses()).toBe(0);
      redoActiveContext();
      expect(statuses()).toBe(1);
   });

   it('does nothing under a note, which undoes in its own editor', () => {
      getOrCreateNoteInstance('note-1');
      restoreActivePointers({ id: 'note-1', type: 'note' });
      expect(canUndoActiveContext()).toBe(false);
      expect(canRedoActiveContext()).toBe(false);
      undoActiveContext();
      expect(statuses()).toBe(1);
   });

   it('does nothing in the menu', () => {
      restoreActivePointers(null);
      undoActiveContext();
      expect(canUndoActiveContext()).toBe(false);
      expect(statuses()).toBe(1);
   });

   it('puts a pointed-at pdf before a character, even with no history', () => {
      getOrCreatePdfInstance('pdf-1');
      restoreActivePointers({ id: 'pdf-1', type: 'pdf' });
      setActiveInstance('char-1');
      undoActiveContext();
      expect(statuses()).toBe(1);
   });
});
