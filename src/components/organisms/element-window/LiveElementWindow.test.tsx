// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { HTMLAttributes, ReactNode } from 'react';
import type { StatusTracker } from '@/lib/types/character';

/*
 * A live window end to end over the real character registry: it opens Live on the owner's element, a tier
 * click lands on the owner, and its undo target walks the owner's history. When the element leaves the
 * character the window turns into a read-only tombstone of its last content that can be copied or closed,
 * and it no longer takes undo.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options?: { name?: string }) => (options?.name ? `${key}:${options.name}` : key) }) }));
vi.mock('react-pop-a-window/styles.css', () => ({}));
vi.mock('react-pop-a-window', async (importOriginal) => ({
   ...(await importOriginal<typeof import('react-pop-a-window')>()),
   PopAWindow: (props: { title: string; rootProps?: HTMLAttributes<HTMLDivElement>; headerActions?: ReactNode; children: ReactNode }) => (
      <div role="dialog" aria-label={props.title} {...props.rootProps}>
         {props.headerActions}
         {props.children}
      </div>
   ),
}));
vi.mock('@/components/ui/Scroller', () => ({
   Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { LiveElementWindow } from './LiveElementWindow';
import { disposeInstance, getOrCreateInstance } from '@/lib/character/characterStoreRegistry';
import { buildNewCharacter, type CharacterStore } from '@/lib/stores/characterStore';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { elementWindowRootProps } from '@/lib/elementWindow/elementWindowDom';
import type { ElementWindowShellProps } from './ElementWindowFrame';
import type { LiveElementAddress } from '@/lib/elementWindow/liveElement';

const shell: ElementWindowShellProps = {
   initialScreen: { x: 100, y: 100 },
   rootProps: elementWindowRootProps('test'),
   focusState: 'front',
   escapeCloses: 'inside',
   zIndex: 45,
   onFocus: () => {},
   onClose: () => {},
};

let owner: CharacterStore;
let ownerId: string;
let address: LiveElementAddress;

const bleeding = (): StatusTracker => ({ id: 't1', name: 'bleeding', trackerType: 'STATUS', tiers: [false, false, false, false, false, false] });

function HostedWindow() {
   const entry = useElementWindowStore((state) => state.windows[0]);
   if (!entry || entry.address.kind !== 'characterTracker') return null;
   return <LiveElementWindow windowKey={entry.key} address={entry.address} label={entry.label} shell={shell} />;
}

const windowKey = () => useElementWindowStore.getState().windows[0].key;
const ownerStatuses = () => owner.getState().character!.trackers.statuses;

beforeEach(() => {
   const character = buildNewCharacter('LEGENDS');
   character.name = 'Kael';
   character.trackers.statuses = [bleeding()];
   ownerId = character.id;
   owner = getOrCreateInstance(ownerId);
   owner.getState().actions.loadCharacter(character, 'drawer-owner');
   useDrawerStore.setState({ pendingItem: null });

   address = { kind: 'characterTracker', characterId: ownerId, slot: 'statuses', trackerId: 't1' };
   useElementWindowStore.getState().actions.open(address, { label: 'bleeding' });
});

afterEach(() => {
   cleanup();
   useElementWindowStore.getState().actions.closeAll();
   disposeInstance(ownerId);
});

describe('LiveElementWindow', () => {
   it('opens Live on the owner, writes to it, and undoes on its history', () => {
      render(<HostedWindow />);

      expect(screen.getByText('ElementWindow.chip.live')).toBeTruthy();
      expect(screen.getByText('ElementWindow.owner.sheet:Kael')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'ElementWindow.mode.edit' })).toBeTruthy();
      expect(screen.queryByText('Common.findInDrawer')).toBeNull();

      fireEvent.click(screen.getByText('3'));
      expect(ownerStatuses()[0].tiers[2]).toBe(true);

      const target = useElementWindowStore.getState().undoTargets[windowKey()];
      expect(target.canUndo()).toBe(true);
      act(() => target.undo());
      expect(ownerStatuses()[0].tiers[2]).toBe(false);
   });

   it('shows the edit fields under the pencil', () => {
      render(<HostedWindow />);
      expect(screen.queryByPlaceholderText('Trackers.statusPlaceholder')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'ElementWindow.mode.edit' }));
      expect(screen.getByPlaceholderText('Trackers.statusPlaceholder')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'ElementWindow.mode.doneEditing' })).toBeTruthy();
   });

   it('turns into a read-only tombstone when the element is removed, and comes back with it', async () => {
      render(<HostedWindow />);

      act(() => owner.getState().actions.removeStatus('t1'));
      await screen.findByText('ElementWindow.chip.sourceRemoved');
      expect(screen.getByText('ElementWindow.banner.sourceRemoved')).toBeTruthy();
      expect(screen.getByText('bleeding')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'ElementWindow.mode.edit' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Common.close' })).toBeTruthy();
      expect(useElementWindowStore.getState().undoTargets[windowKey()]).toBeUndefined();

      // A tier click on the tombstone reaches no character.
      const before = owner.getState().character;
      fireEvent.click(screen.getByText('3'));
      expect(owner.getState().character).toBe(before);

      fireEvent.click(screen.getByRole('button', { name: /ElementWindow\.saveCopy/ }));
      await waitFor(() => expect(useDrawerStore.getState().pendingItem).not.toBeNull());
      expect((useDrawerStore.getState().pendingItem!.content as StatusTracker).name).toBe('bleeding');

      act(() => owner.temporal.getState().undo());
      await screen.findByText('ElementWindow.chip.live');
      expect(useElementWindowStore.getState().undoTargets[windowKey()]).toBeDefined();
   });
});
