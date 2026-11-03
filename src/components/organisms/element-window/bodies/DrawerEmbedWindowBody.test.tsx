// @vitest-environment jsdom

// -- Library Imports --
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { Card, StatusTracker } from '@/lib/types/character';
import type { DrawerItemContent, GeneralItemType } from '@/lib/types/drawer';
import type { WindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';

/*
 * The drawer window body writes only through its sink, and only while unlocked: locking after a typed edit
 * commits exactly one command, a locked window performs no write when its card is flipped, and a tapped
 * mention writes nothing anywhere. An outer store stands in for the active tab and must stay untouched.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
// The menu primitives render inline, so the test drives the window's own wiring rather than Radix.
vi.mock('@/components/ui/dropdown-menu', () => ({
   DropdownMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
   DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
   DropdownMenuContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
   DropdownMenuItem: ({ children, disabled, onSelect }: { children: ReactNode; disabled?: boolean; onSelect?: () => void }) => (
      <button type="button" disabled={disabled} onClick={() => onSelect?.()}>{children}</button>
   ),
}));

import { DrawerEmbedWindowBody } from './DrawerEmbedWindowBody';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';
import { createCharacterStore, type CharacterStore } from '@/lib/stores/characterStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { getReadonlyEmbedStore } from '@/lib/board/useEmbedCharacterStore';
import { createDrawerItemSink, type DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import { drawerEmbedFootprint } from '@/lib/elementWindow/elementWindowSize';
import { readWindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import { emptyChallengeDetails } from '@/lib/utils/character';

const ITEM_ID = 'item-1';
const WINDOW_KEY = `drawerItem:${ITEM_ID}`;

const statusTracker = (): StatusTracker => ({ id: 't1', name: 'bleeding', trackerType: 'STATUS', tiers: [false, false, false, false, false, false] });
const challengeCard = (): Card => ({
   id: 'c1',
   title: 'Marrow-Hag',
   isFlipped: false,
   cardType: 'CHALLENGE_CARD',
   details: { ...emptyChallengeDetails('LEGENDS'), flavor: 'The mist carries {frightened-2}.' },
});

let activeTab: CharacterStore;
let actionsSlot: HTMLElement;
let execute: ReturnType<typeof vi.fn>;
let onDisplaySpy: ReturnType<typeof vi.fn>;

function makeSink(type: GeneralItemType, content: DrawerItemContent): DrawerItemSink {
   return createDrawerItemSink({ itemId: ITEM_ID, readStored: async () => ({ type, content }), execute });
}

function Harness({ type, content, editing, sink }: { type: GeneralItemType; content: DrawerItemContent; editing: boolean; sink: DrawerItemSink }) {
   const [display, setDisplay] = useState<WindowCardDisplay>(() => readWindowCardDisplay(content));
   return (
      <ActiveCharacterStoreContext.Provider value={activeTab}>
         <DrawerEmbedWindowBody
            windowKey={WINDOW_KEY}
            type={type}
            slot={type === 'STATUS_TRACKER' ? 'statuses' : 'cards'}
            content={content}
            editing={editing}
            display={display}
            onDisplayChange={(next) => { onDisplaySpy(next); setDisplay(next); }}
            footprint={drawerEmbedFootprint(type, content, display)}
            sink={sink}
            onCommit={(next) => { void sink.commit(next); }}
            actionsSlot={actionsSlot}
         />
      </ActiveCharacterStoreContext.Provider>
   );
}

beforeEach(() => {
   activeTab = createCharacterStore();
   activeTab.getState().actions.createCharacter('LEGENDS');
   actionsSlot = document.createElement('div');
   document.body.appendChild(actionsSlot);
   execute = vi.fn(async () => {});
   onDisplaySpy = vi.fn();
   useElementWindowStore.getState().actions.open({ kind: 'drawerItem', itemId: ITEM_ID }, { label: 'Item' });
});

afterEach(() => {
   cleanup();
   actionsSlot.remove();
   useElementWindowStore.getState().actions.closeAll();
});

describe('DrawerEmbedWindowBody', () => {
   it('commits exactly one command when locking after a typed edit, and registers undo only while unlocked', async () => {
      const content = statusTracker();
      const sink = makeSink('STATUS_TRACKER', content);
      const tabBefore = activeTab.getState().character;
      const { rerender } = render(<Harness type="STATUS_TRACKER" content={content} editing sink={sink} />);
      expect(useElementWindowStore.getState().undoTargets[WINDOW_KEY]).toBeDefined();

      fireEvent.change(screen.getByPlaceholderText('Trackers.statusPlaceholder'), { target: { value: 'poisoned' } });
      expect(execute).not.toHaveBeenCalled();

      rerender(<Harness type="STATUS_TRACKER" content={content} editing={false} sink={sink} />);
      await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
      await sink.idle();

      expect(execute).toHaveBeenCalledTimes(1);
      expect((execute.mock.calls[0][1] as StatusTracker).name).toBe('poisoned');
      expect(useElementWindowStore.getState().undoTargets[WINDOW_KEY]).toBeUndefined();
      expect(activeTab.getState().character).toBe(tabBefore);
   });

   it('performs no write when a locked window flips its card', async () => {
      const content = challengeCard();
      const sink = makeSink('CHALLENGE_CARD', content);
      const readonlyBefore = getReadonlyEmbedStore('LEGENDS').getState().character;
      render(<Harness type="CHALLENGE_CARD" content={content} editing={false} sink={sink} />);

      expect(screen.getByRole('button', { name: 'BoardView.editChallengeCard' })).toHaveProperty('disabled', true);
      fireEvent.click(screen.getByRole('button', { name: 'BoardView.flipEmbed' }));
      await act(async () => { await sink.idle(); });

      expect(onDisplaySpy).toHaveBeenCalledWith(expect.objectContaining({ isFlipped: true }));
      expect(sink.pending()).toBe(false);
      expect(execute).not.toHaveBeenCalled();
      expect(getReadonlyEmbedStore('LEGENDS').getState().character).toBe(readonlyBefore);
      expect(useElementWindowStore.getState().undoTargets[WINDOW_KEY]).toBeUndefined();
   });

   it('writes nothing when a mention is tapped', async () => {
      const content = challengeCard();
      const sink = makeSink('CHALLENGE_CARD', content);
      const tabBefore = activeTab.getState().character;
      render(<Harness type="CHALLENGE_CARD" content={content} editing={false} sink={sink} />);

      const pill = screen.getAllByText((text) => text.includes('frightened'))[0];
      expect(pill.closest('button')).toBeNull();
      fireEvent.click(pill);
      await act(async () => { await sink.idle(); });

      expect(execute).not.toHaveBeenCalled();
      expect(sink.pending()).toBe(false);
      expect(activeTab.getState().character).toBe(tabBefore);
      expect(activeTab.getState().character?.trackers.statuses).toHaveLength(0);
   });
});
