// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { StatusTracker } from '@/lib/types/character';

/*
 * A drawer window end to end over the real repository, drawer store and command engine (fake-indexeddb): it
 * opens locked on the saved row, unlocking shows the banner, and an edit made while unlocked lands on the row
 * as one undoable command once the window locks again.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-pop-a-window/styles.css', () => ({}));
vi.mock('react-pop-a-window', () => ({
   PopAWindow: (props: { title: string; headerActions?: ReactNode; children: ReactNode }) => (
      <div role="dialog" aria-label={props.title}>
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
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

const tracker = (): StatusTracker => ({ id: 't1', name: 'bleeding', trackerType: 'STATUS', tiers: [false, false, false, false, false, false] });

const shell = {
   initialScreen: { x: 100, y: 100 },
   className: 'cotm-element-window',
   focusState: 'front' as const,
   escapeCloses: false,
   zIndex: 45,
   onFocus: () => {},
   onClose: () => {},
};

let itemId: string;

beforeEach(async () => {
   await drawerDatabase.folders.clear();
   await drawerDatabase.items.clear();
   drawerCommandEngine.clear();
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
      render(<DrawerItemWindow windowKey={`drawerItem:${itemId}`} itemId={itemId} label="Bleeding" shell={shell} />);

      await screen.findByText('bleeding');
      expect(screen.getByText('ElementWindow.chip.saved')).toBeTruthy();
      expect(screen.queryByText('ElementWindow.banner.editingSaved')).toBeNull();
      expect(screen.getByRole('button', { name: /ElementWindow\.makeWorkingCopy/ })).toHaveProperty('disabled', true);

      fireEvent.click(screen.getByRole('button', { name: 'ElementWindow.mode.unlock' }));
      expect(screen.getByText('ElementWindow.banner.editingSaved')).toBeTruthy();

      fireEvent.change(screen.getByPlaceholderText('Trackers.statusPlaceholder'), { target: { value: 'poisoned' } });
      fireEvent.click(screen.getByRole('button', { name: 'ElementWindow.mode.lock' }));

      await waitFor(async () => expect(((await repository.getItem(itemId))?.content as StatusTracker).name).toBe('poisoned'));
      await screen.findByText('poisoned');
      expect(screen.queryByText('ElementWindow.banner.editingSaved')).toBeNull();

      await drawerCommandEngine.undo();
      expect(((await repository.getItem(itemId))?.content as StatusTracker).name).toBe('bleeding');
      expect(drawerCommandEngine.canUndo()).toBe(false);
   });
});
