// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { HTMLAttributes, ReactNode } from 'react';
import type { StatusTracker } from '@/lib/types/character';

/*
 * A drawer window end to end over the real repository, drawer store and command engine (fake-indexeddb): it
 * opens locked on the saved row, unlocking shows the banner, and an edit made while unlocked lands on the row
 * as one undoable command once the window locks again. A row edited elsewhere raises Updated on a locked
 * window until the next press; a deleted row turns it into a read-only tombstone; Make a working copy
 * re-binds it to the new row, unlocked.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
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

import { DrawerItemWindow } from './DrawerItemWindow';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import * as repository from '@/lib/drawer/drawerRepository';
import { drawerCommandEngine } from '@/lib/drawer/drawerCommandEngine';
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { elementWindowRootProps } from '@/lib/elementWindow/elementWindowDom';
import type { ElementWindowShellProps } from './ElementWindowFrame';

const tracker = (name = 'bleeding'): StatusTracker => ({ id: 't1', name, trackerType: 'STATUS', tiers: [false, false, false, false, false, false] });

const shell: ElementWindowShellProps = {
   initialScreen: { x: 100, y: 100 },
   rootProps: elementWindowRootProps('test'),
   focusState: 'front',
   escapeCloses: 'inside',
   zIndex: 45,
   onFocus: () => {},
   onClose: () => {},
};

let itemId: string;

/** Renders the window the host would, following the store entry through a rebind. */
function HostedWindow() {
   const entry = useElementWindowStore((state) => state.windows[0]);
   if (!entry || entry.address.kind !== 'drawerItem') return null;
   return <DrawerItemWindow windowKey={entry.key} itemId={entry.address.itemId} label={entry.label} handoff={entry.handoff ?? null} shell={shell} />;
}

const unlockButton = () => screen.queryByRole('button', { name: 'ElementWindow.mode.unlock' });

beforeEach(async () => {
   await drawerDatabase.folders.clear();
   await drawerDatabase.items.clear();
   drawerCommandEngine.clear();
   useDrawerStore.setState({ pendingItem: null });
   const record = await repository.createItem({ name: 'Bleeding', game: 'NEUTRAL', type: 'STATUS_TRACKER', content: tracker(), parentFolderId: null });
   itemId = record.id;
   useElementWindowStore.getState().actions.open({ kind: 'drawerItem', itemId }, { label: 'Bleeding' });
});

afterEach(() => {
   cleanup();
   useElementWindowStore.getState().actions.closeAll();
});

describe('DrawerItemWindow', () => {
   it('opens locked, unlocks under the banner, and commits one command on lock', async () => {
      render(<HostedWindow />);

      await screen.findByText('bleeding');
      expect(screen.getByText('ElementWindow.chip.saved')).toBeTruthy();
      expect(screen.queryByText('ElementWindow.banner.editingSaved')).toBeNull();
      expect(screen.getByRole('button', { name: /ElementWindow\.makeWorkingCopy/ })).toHaveProperty('disabled', false);

      fireEvent.click(unlockButton()!);
      expect(screen.getByText('ElementWindow.banner.editingSaved')).toBeTruthy();

      fireEvent.change(screen.getByPlaceholderText('Trackers.statusPlaceholder'), { target: { value: 'poisoned' } });
      fireEvent.click(screen.getByRole('button', { name: 'ElementWindow.mode.lock' }));

      await waitFor(async () => expect(((await repository.getItem(itemId))?.content as StatusTracker).name).toBe('poisoned'));
      await screen.findByText('poisoned');
      expect(screen.queryByText('ElementWindow.banner.editingSaved')).toBeNull();
      // The window's own commit is not an outside edit.
      expect(screen.queryByText('ElementWindow.chip.updated')).toBeNull();

      await drawerCommandEngine.undo();
      expect(((await repository.getItem(itemId))?.content as StatusTracker).name).toBe('bleeding');
      expect(drawerCommandEngine.canUndo()).toBe(false);
   });

   it('opens unlocked when it mounts from a handoff', async () => {
      render(<DrawerItemWindow windowKey={`drawerItem:${itemId}`} itemId={itemId} label="Bleeding" handoff={{ rect: null, unlocked: true }} shell={shell} />);
      await screen.findByDisplayValue('bleeding');
      expect(screen.getByText('ElementWindow.banner.editingSaved')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'ElementWindow.mode.lock' })).toBeTruthy();
   });

   it('raises Updated on a locked window edited elsewhere, until the next press in it', async () => {
      render(<HostedWindow />);
      await screen.findByText('bleeding');

      await repository.updateItemContent(itemId, tracker('burning'));
      await screen.findByText('burning');
      expect(screen.getByText('ElementWindow.chip.updated')).toBeTruthy();

      fireEvent.pointerDown(screen.getByRole('dialog'));
      expect(screen.queryByText('ElementWindow.chip.updated')).toBeNull();
   });

   it('turns into a read-only tombstone when the row is deleted, and never re-creates it', async () => {
      render(<HostedWindow />);
      await screen.findByText('bleeding');

      await useDrawerStore.getState().actions.deleteItem(itemId);
      await screen.findByText('ElementWindow.chip.sourceRemoved');
      expect(screen.getByText('ElementWindow.banner.sourceRemoved')).toBeTruthy();
      expect(screen.getByText('ElementWindow.banner.readOnly')).toBeTruthy();
      expect(screen.getByText('bleeding')).toBeTruthy();
      expect(unlockButton()).toBeNull();
      expect(screen.queryByText('Common.findInDrawer')).toBeNull();
      expect(screen.queryByRole('button', { name: /ElementWindow\.makeWorkingCopy/ })).toBeNull();
      expect(screen.getByRole('button', { name: 'Common.close' })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: /ElementWindow\.saveCopy/ }));
      await waitFor(() => expect(useDrawerStore.getState().pendingItem).not.toBeNull());
      expect((useDrawerStore.getState().pendingItem!.content as StatusTracker).name).toBe('bleeding');
      expect(await repository.getItem(itemId)).toBeUndefined();
   });

   it('re-binds to a working copy, unlocked, once the copy is named', async () => {
      render(<HostedWindow />);
      await screen.findByText('bleeding');

      fireEvent.click(screen.getByRole('button', { name: /ElementWindow\.makeWorkingCopy/ }));
      await waitFor(() => expect(useDrawerStore.getState().pendingItem).not.toBeNull());
      const pending = useDrawerStore.getState().pendingItem!;
      const { actions } = useDrawerStore.getState();
      await actions.addItem('Bleeding (copy)', pending.game, pending.type, pending.content, pending.parentFolderId, pending.presetId);
      actions.clearPendingItemDrop();

      await screen.findByText('ElementWindow.banner.editingSaved');
      expect(useElementWindowStore.getState().windows.map((entry) => entry.key)).toEqual([`drawerItem:${pending.presetId}`]);
      expect(screen.getByRole('dialog', { name: 'Bleeding (copy)' })).toBeTruthy();

      // An edit now lands on the copy, never on the source.
      fireEvent.change(screen.getByPlaceholderText('Trackers.statusPlaceholder'), { target: { value: 'poisoned' } });
      fireEvent.click(screen.getByRole('button', { name: 'ElementWindow.mode.lock' }));
      await waitFor(async () => expect(((await repository.getItem(pending.presetId!))?.content as StatusTracker).name).toBe('poisoned'));
      expect(((await repository.getItem(itemId))?.content as StatusTracker).name).toBe('bleeding');
   });
});
