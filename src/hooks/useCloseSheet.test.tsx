// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

// Hoisted so the module-mock factories (which run above the imports) can close over them without a TDZ hit.
const { mobileCloseSheet, saveCharacter, hasUnsavedWork } = vi.hoisted(() => ({
   mobileCloseSheet: vi.fn(),
   saveCharacter: vi.fn(async (_onSaved?: () => void) => {}),
   hasUnsavedWork: vi.fn(async () => false),
}));

const characterState = {
   character: null as { id: string; drawerItemId?: string } | null,
   hasUnsavedChanges: false,
};

vi.mock('@/lib/character/tabManagerStore', () => ({
   useTabManagerActions: () => ({ mobileCloseSheet }),
}));
vi.mock('@/lib/stores/characterStore', () => ({
   useCharacterStore: (selector: (state: typeof characterState) => unknown) => selector(characterState),
}));
vi.mock('@/lib/save/hasUnsavedWork', () => ({ hasUnsavedWork }));

import { useCloseSheet } from './useCloseSheet';

beforeEach(() => {
   characterState.character = null;
   characterState.hasUnsavedChanges = false;
});

afterEach(() => {
   cleanup();
   mobileCloseSheet.mockClear();
   saveCharacter.mockReset();
   hasUnsavedWork.mockClear();
});

describe('useCloseSheet variant selection', () => {
   it('is clean when there are no unsaved changes', () => {
      characterState.character = { id: 'x', drawerItemId: 'item-1' };
      characterState.hasUnsavedChanges = false;

      expect(renderHook(() => useCloseSheet(saveCharacter)).result.current.variant).toBe('clean');
   });

   it('is dirty-linked when dirty and linked to a drawer item', () => {
      characterState.character = { id: 'x', drawerItemId: 'item-1' };
      characterState.hasUnsavedChanges = true;

      expect(renderHook(() => useCloseSheet(saveCharacter)).result.current.variant).toBe('dirty-linked');
   });

   it('is dirty-unlinked when dirty and never saved', () => {
      characterState.character = { id: 'x' };
      characterState.hasUnsavedChanges = true;

      expect(renderHook(() => useCloseSheet(saveCharacter)).result.current.variant).toBe('dirty-unlinked');
   });
});

describe('useCloseSheet request/cancel', () => {
   it('stages a confirm on request without tearing down', async () => {
      const { result } = renderHook(() => useCloseSheet(saveCharacter));

      expect(result.current.pendingClose).toBe(false);
      await act(() => result.current.requestClose());

      expect(result.current.pendingClose).toBe(true);
      expect(mobileCloseSheet).not.toHaveBeenCalled();
   });

   it('cancel dismisses without tearing down or saving', async () => {
      const { result } = renderHook(() => useCloseSheet(saveCharacter));

      await act(() => result.current.requestClose());
      act(() => result.current.cancelClose());

      expect(result.current.pendingClose).toBe(false);
      expect(mobileCloseSheet).not.toHaveBeenCalled();
      expect(saveCharacter).not.toHaveBeenCalled();
   });
});

describe('useCloseSheet request with a linked character', () => {
   it('checks the drawer item still exists before showing the confirm', async () => {
      characterState.character = { id: 'x', drawerItemId: 'item-1' };
      const { result } = renderHook(() => useCloseSheet(saveCharacter));

      await act(() => result.current.requestClose());
      expect(hasUnsavedWork).toHaveBeenCalledWith({ id: 'x', type: 'character' });
   });
});

describe('useCloseSheet clean close', () => {
   it('tears down without saving', async () => {
      characterState.character = { id: 'x', drawerItemId: 'item-1' };
      const { result } = renderHook(() => useCloseSheet(saveCharacter));

      await act(() => result.current.requestClose());
      act(() => result.current.close());

      expect(mobileCloseSheet).toHaveBeenCalledTimes(1);
      expect(saveCharacter).not.toHaveBeenCalled();
      expect(result.current.pendingClose).toBe(false);
   });
});

describe('useCloseSheet dirty + linked', () => {
   beforeEach(() => {
      characterState.character = { id: 'x', drawerItemId: 'item-1' };
      characterState.hasUnsavedChanges = true;
   });

   it('Save & Close tears down only once the save reports success', async () => {
      const { result } = renderHook(() => useCloseSheet(saveCharacter));

      // The save resolves without reporting success, as when it fails or waits for a name.
      await act(() => result.current.saveAndClose());
      expect(saveCharacter).toHaveBeenCalledTimes(1);
      expect(mobileCloseSheet).not.toHaveBeenCalled();

      act(() => saveCharacter.mock.calls[0][0]!());
      expect(mobileCloseSheet).toHaveBeenCalledTimes(1);
   });

   it('Close Without Saving tears down with no save', () => {
      const { result } = renderHook(() => useCloseSheet(saveCharacter));

      act(() => result.current.close());

      expect(mobileCloseSheet).toHaveBeenCalledTimes(1);
      expect(saveCharacter).not.toHaveBeenCalled();
   });
});

describe('useCloseSheet dirty + unlinked (never saved)', () => {
   beforeEach(() => {
      characterState.character = { id: 'x' };
      characterState.hasUnsavedChanges = true;
   });

   it('Save to Drawer saves with no teardown attached', async () => {
      const { result } = renderHook(() => useCloseSheet(saveCharacter));

      await act(() => result.current.requestClose());
      act(() => result.current.saveToDrawer());

      expect(saveCharacter).toHaveBeenCalledWith();
      expect(mobileCloseSheet).not.toHaveBeenCalled();
      expect(result.current.pendingClose).toBe(false); // confirm dismissed so it isn't stacked under the naming window
   });

   it('Close Without Saving loses the never-saved character with no save', () => {
      const { result } = renderHook(() => useCloseSheet(saveCharacter));

      act(() => result.current.close());

      expect(mobileCloseSheet).toHaveBeenCalledTimes(1);
      expect(saveCharacter).not.toHaveBeenCalled();
   });
});
