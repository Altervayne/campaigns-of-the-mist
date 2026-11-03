// @vitest-environment jsdom

// -- Library Imports --
import { useCallback } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

/*
 * Save As of a character whose element window still buffers an edit. The windows close before the fork reads
 * the character, so the edit rides into the fork rather than into the discarded original. A stand-in window
 * body holds the edit in the real debounced buffer and flushes it into the owner on unmount, as every real
 * body does. Runs against fake-indexeddb.
 */

const mocks = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock('@/lib/elementWindow/elementWindowToasts', () => ({
   notifyOwnerWindowsClosed: mocks.notify,
   notifyWindowCapClosed: vi.fn(),
}));

import { forkCharacterToDrawerItem } from './forkToDrawer';
import { useInputDebouncer } from '@/hooks/useInputDebouncer';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { disposeInstance, getCharacterInstanceIds, peekInstance } from '@/lib/character/characterStoreRegistry';
import { detachPersistenceHandle } from '@/lib/character/characterPersistence';
import { getCharacter, saveCharacter } from '@/lib/character/characterRepository';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { ownerIdOf } from '@/lib/elementWindow/elementAddress';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Type Imports --
import type { Character } from '@/lib/types/character';

const character = (id: string, name: string): Character =>
   ({ id, name, game: 'LEGENDS', cards: [], journals: [], sheetLayout: [], trackers: { statuses: [], storyTags: [], storyThemes: [] } }) as unknown as Character;

/** A window body bound to its owner's name through a debounced buffer that flushes on unmount. */
function StandInBody({ windowKey, characterId }: { windowKey: string; characterId: string }) {
   const name = peekInstance(characterId)?.getState().character?.name ?? '';
   const commit = useCallback((value: string) => {
      peekInstance(characterId)?.getState().actions.updateCharacterName(value);
   }, [characterId]);
   const [value, setValue] = useInputDebouncer(name, commit);
   return <input aria-label={windowKey} value={value} onChange={(event) => setValue(event.target.value)} />;
}

function StandInHost() {
   const windows = useElementWindowStore((state) => state.windows);
   return windows.map((entry) => {
      const owner = ownerIdOf(entry.address);
      return owner ? <StandInBody key={entry.key} windowKey={entry.key} characterId={owner} /> : null;
   });
}

beforeEach(async () => {
   mocks.notify.mockReset();
   await drawerDatabase.characters.clear();
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   useElementWindowStore.setState({ windows: [], activeKey: null, flashNonces: {}, undoTargets: {} });
});

afterEach(async () => {
   cleanup();
   getCharacterInstanceIds().forEach((id) => {
      detachPersistenceHandle(id);
      disposeInstance(id);
   });
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   await new Promise((resolve) => setTimeout(resolve, 0));
});

describe('forkCharacterToDrawerItem with an open element window', () => {
   it('carries the window pending edit into the fork and closes the window once', async () => {
      const saved = { ...character('A', 'Kael'), drawerItemId: 'drawer-a' } as Character;
      await saveCharacter(saved);
      useTabManagerStore.getState().actions.openCharacterTab(saved, 'drawer-a');
      render(<StandInHost />);
      act(() => {
         useElementWindowStore.getState().actions.open({ kind: 'characterCard', characterId: 'A', cardId: 'c1' }, { label: 'c1' });
      });
      fireEvent.change(screen.getByLabelText('characterCard:A:c1'), { target: { value: 'Kael the Bold' } });

      let forked: Character | null = null;
      await act(async () => {
         forked = await forkCharacterToDrawerItem('drawer-fork');
      });

      expect(forked).not.toBeNull();
      const fork = forked as unknown as Character;
      expect(fork.id).not.toBe('A');
      expect(fork.name).toBe('Kael the Bold');
      expect((await getCharacter(fork.id))?.name).toBe('Kael the Bold');
      expect(useElementWindowStore.getState().windows).toEqual([]);
      expect(mocks.notify).toHaveBeenCalledTimes(1);
   });
});
