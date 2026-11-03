// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { RollTableContent } from '@/lib/rolltable/types';

/*
 * A drawer roll table window keeps its rolls to itself: a roll shows in the window and never reaches the
 * sink, and an entry edit commits once with the stored row's roll results and display mode, not the
 * window's. A tapped mention in a result never reaches the board mint.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/ui/Scroller', () => ({
   Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
const boardMint = vi.fn();
vi.mock('@/hooks/board/useBoardMentionMint', () => ({ useBoardMentionMint: () => boardMint }));

import { DrawerRollTableWindowBody } from './DrawerRollTableWindowBody';
import { createDrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

const ITEM_ID = 'table-1';
const WINDOW_KEY = `drawerItem:${ITEM_ID}`;

const STORED_ROLL = { id: 'r0', entryId: 'e1', text: 'Stored result' };

const storedTable = (): RollTableContent => ({
   title: 'Rumors',
   entries: [{ id: 'e1', weight: 1, text: 'A lantern in the lighthouse {frightened-2}' }],
   display: 'weight',
   lastRoll: STORED_ROLL,
   history: [STORED_ROLL],
});

let execute: ReturnType<typeof vi.fn>;

function renderBody(editing: boolean, table: RollTableContent = storedTable()) {
   const sink = createDrawerItemSink({ itemId: ITEM_ID, readStored: async () => ({ type: 'ROLL_TABLE', content: storedTable() }), execute });
   const onCommit = (next: unknown) => { void sink.commit(next); };
   const view = render(<DrawerRollTableWindowBody windowKey={WINDOW_KEY} table={table} editing={editing} sink={sink} onCommit={onCommit} />);
   return { sink, ...view };
}

beforeEach(() => {
   // Reduced motion settles a roll at once.
   window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
   execute = vi.fn(async () => {});
   boardMint.mockClear();
   useElementWindowStore.getState().actions.open({ kind: 'drawerItem', itemId: ITEM_ID }, { label: 'Rumors' });
});

afterEach(() => {
   cleanup();
   useElementWindowStore.getState().actions.closeAll();
});

describe('DrawerRollTableWindowBody', () => {
   it('shows a roll in the window and never commits it', async () => {
      const { sink } = renderBody(false);
      expect(screen.getByText('Stored result')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /BoardView\.rollTableRoll/ }));
      await act(async () => { await sink.idle(); });

      // The new result replaced the stored one in the window; the older one sits in the collapsed log.
      expect(screen.queryByText('Stored result')).toBeNull();
      expect(sink.pending()).toBe(false);
      expect(execute).not.toHaveBeenCalled();
   });

   it('commits one entry edit with the stored roll results and display mode', async () => {
      const { sink } = renderBody(true);
      fireEvent.click(screen.getByRole('button', { name: /BoardView\.rollTableRoll/ }));
      fireEvent.click(screen.getByRole('button', { name: 'BoardView.rollTableDisplayPercent' }));

      const field = screen.getByPlaceholderText('BoardView.rollTableEntryPlaceholder');
      fireEvent.change(field, { target: { value: 'The tide table was rewritten' } });
      fireEvent.blur(field);
      await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
      await sink.idle();

      expect(execute).toHaveBeenCalledTimes(1);
      const written = execute.mock.calls[0][1] as RollTableContent & { kind?: string };
      expect(written.entries[0].text).toBe('The tide table was rewritten');
      expect(written.lastRoll).toEqual(STORED_ROLL);
      expect(written.history).toEqual([STORED_ROLL]);
      expect(written.display).toBe('weight');
      expect(written.kind).toBeUndefined();
   });

   it('keeps a tapped mention away from the board mint', () => {
      renderBody(false);
      fireEvent.click(screen.getByRole('button', { name: /BoardView\.rollTableRoll/ }));
      const pill = screen.getAllByText((text) => text.includes('frightened'))[0];
      fireEvent.click(pill);
      expect(boardMint).not.toHaveBeenCalled();
   });

   it('shows the empty state while locked and hides it while editing', () => {
      const empty = { ...storedTable(), entries: [] };
      const { rerender, sink } = renderBody(false, empty);
      expect(screen.getByText('ElementWindow.empty.rollTable')).toBeTruthy();
      rerender(<DrawerRollTableWindowBody windowKey={WINDOW_KEY} table={empty} editing sink={sink} onCommit={() => {}} />);
      expect(screen.queryByText('ElementWindow.empty.rollTable')).toBeNull();
   });
});
