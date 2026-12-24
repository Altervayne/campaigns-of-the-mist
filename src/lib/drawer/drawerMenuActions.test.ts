// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Module Imports --
import { drawerFolderMenuActions, drawerItemMenuActions } from './drawerMenuActions';

// -- Type Imports --
import type { PdfDocument } from '@/lib/types/pdf';
import type { DrawerItem } from '@/lib/types/drawer';

const card = { type: 'CHARACTER_CARD' as const, content: {} as DrawerItem['content'] };
const note = { type: 'NOTE' as const, content: {} as DrawerItem['content'] };
const pdfWith = (annotations: PdfDocument['annotations']) => ({
   type: 'PDF' as const,
   content: { annotations } as unknown as DrawerItem['content'],
});

describe('drawerItemMenuActions', () => {
   it('lists Open in window first when the type is capable, then the shared set', () => {
      expect(drawerItemMenuActions(card, { canOpenInWindow: true })).toEqual([
         'OPEN_IN_WINDOW', 'RENAME', 'MOVE', 'TAGS', 'EXPORT', 'DELETE',
      ]);
   });

   it('omits Open in window when the type is not capable', () => {
      expect(drawerItemMenuActions(note, { canOpenInWindow: false })).toEqual([
         'RENAME', 'MOVE', 'TAGS', 'EXPORT', 'DELETE',
      ]);
   });

   it('offers Tags in every item menu', () => {
      for (const canOpenInWindow of [true, false]) {
         for (const withJumpTo of [true, false]) {
            for (const withExport of [true, false]) {
               expect(drawerItemMenuActions(card, { canOpenInWindow, withJumpTo, withExport })).toContain('TAGS');
            }
         }
      }
   });

   it('offers Jump to only for search results, right after Open in window', () => {
      expect(drawerItemMenuActions(card, { canOpenInWindow: true })).not.toContain('JUMP_TO');
      expect(drawerItemMenuActions(card, { canOpenInWindow: true, withJumpTo: true }).slice(0, 2)).toEqual(['OPEN_IN_WINDOW', 'JUMP_TO']);
      expect(drawerItemMenuActions(note, { canOpenInWindow: false, withJumpTo: true })[0]).toBe('JUMP_TO');
   });

   it('drops Export for a content-free result', () => {
      expect(drawerItemMenuActions({ type: 'PDF' }, { canOpenInWindow: false, withJumpTo: true, withExport: false })).toEqual([
         'JUMP_TO', 'RENAME', 'MOVE', 'TAGS', 'DELETE',
      ]);
   });

   it('offers Export annotations only for a PDF that carries markup, between Export and Delete', () => {
      const annotated = pdfWith({ a: [] } as unknown as PdfDocument['annotations']);
      expect(drawerItemMenuActions(annotated, { canOpenInWindow: false })).toEqual([
         'RENAME', 'MOVE', 'TAGS', 'EXPORT', 'EXPORT_ANNOTATIONS', 'DELETE',
      ]);
      expect(drawerItemMenuActions(pdfWith(undefined), { canOpenInWindow: false })).not.toContain('EXPORT_ANNOTATIONS');
      expect(drawerItemMenuActions(card, { canOpenInWindow: true })).not.toContain('EXPORT_ANNOTATIONS');
   });

   it('offers Open only for a file kept as is', () => {
      expect(drawerItemMenuActions({ type: 'KEPT_FILE' }, { canOpenInWindow: false })).toEqual(['OPEN', 'RENAME', 'MOVE', 'TAGS', 'EXPORT', 'DELETE']);
      expect(drawerItemMenuActions(card, { canOpenInWindow: true })).not.toContain('OPEN');
   });

   it('always ends with Delete', () => {
      expect(drawerItemMenuActions(card, { canOpenInWindow: true, withJumpTo: true }).at(-1)).toBe('DELETE');
   });
});

describe('drawerFolderMenuActions', () => {
   it('lists rename, move, export and delete, never a window or tags', () => {
      const actions = drawerFolderMenuActions();
      expect(actions).toEqual(['RENAME', 'MOVE', 'EXPORT', 'DELETE']);
      expect(actions).not.toContain('OPEN_IN_WINDOW');
      expect(actions).not.toContain('TAGS');
   });
});
