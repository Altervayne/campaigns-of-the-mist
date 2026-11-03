// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// -- Type Imports --
import type { Journal } from '@/lib/types/board';

/*
 * A drawer journal window commits through its sink once per edit session: locking after typing in the page
 * commits exactly one write, a locked window writes nothing, and an empty journal reads as empty only while
 * locked.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
const boardMint = vi.fn();
vi.mock('@/hooks/board/useBoardMentionMint', () => ({ useBoardMentionMint: () => boardMint }));

class ResizeObserverStub {
   observe() {}
   unobserve() {}
   disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

import { DrawerJournalWindowBody } from './DrawerJournalWindowBody';
import { createDrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import { DRAWER_JOURNAL_FOOTPRINT } from '@/lib/elementWindow/elementWindowSize';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useJournalViewStore } from '@/lib/stores/journalViewStore';

const ITEM_ID = 'journal-1';
const WINDOW_KEY = `drawerItem:${ITEM_ID}`;

const journal = (text: string): Journal => ({ id: 'j1', title: 'Marsh Road log', pages: [{ id: 'p1', text }], bookmarks: [] });

let execute: ReturnType<typeof vi.fn>;

function makeSink(stored: Journal) {
   return createDrawerItemSink({ itemId: ITEM_ID, readStored: async () => ({ type: 'JOURNAL', content: stored }), execute });
}

function body(content: Journal, editing: boolean, sink: ReturnType<typeof makeSink>) {
   return (
      <DrawerJournalWindowBody
         windowKey={WINDOW_KEY}
         journal={content}
         editing={editing}
         footprint={DRAWER_JOURNAL_FOOTPRINT}
         sink={sink}
         onCommit={(next) => { void sink.commit(next); }}
         actionsSlot={null}
      />
   );
}

beforeEach(() => {
   useJournalViewStore.setState({ journalView: {} });
   execute = vi.fn(async () => {});
   boardMint.mockClear();
   useElementWindowStore.getState().actions.open({ kind: 'drawerItem', itemId: ITEM_ID }, { label: 'Marsh Road log' });
});

afterEach(() => {
   cleanup();
   useElementWindowStore.getState().actions.closeAll();
});

describe('DrawerJournalWindowBody', () => {
   it('commits once when it locks after typing, and registers undo only while unlocked', async () => {
      const content = journal('Day nine.');
      const sink = makeSink(content);
      const { rerender } = render(body(content, true, sink));
      expect(useElementWindowStore.getState().undoTargets[WINDOW_KEY]).toBeDefined();

      fireEvent.change(screen.getByPlaceholderText('BoardView.journalPlaceholder'), { target: { value: 'Day nine. The ferryman waits.' } });
      expect(execute).not.toHaveBeenCalled();

      rerender(body(content, false, sink));
      await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
      await sink.idle();

      expect(execute).toHaveBeenCalledTimes(1);
      expect((execute.mock.calls[0][1] as Journal).pages[0].text).toBe('Day nine. The ferryman waits.');
      expect(useElementWindowStore.getState().undoTargets[WINDOW_KEY]).toBeUndefined();
   });

   it('writes nothing while locked, and a tapped mention stays inert', async () => {
      const content = journal('The far bank smells of iron. {frightened-2}');
      const sink = makeSink(content);
      const { unmount } = render(body(content, false, sink));

      fireEvent.click(screen.getAllByText((text) => text.includes('frightened'))[0]);
      unmount();
      await sink.idle();

      expect(boardMint).not.toHaveBeenCalled();
      expect(execute).not.toHaveBeenCalled();
   });

   it('reads as empty only while locked', () => {
      const content = journal('');
      const sink = makeSink(content);
      const { rerender } = render(body(content, false, sink));
      expect(screen.getByText('ElementWindow.empty.journal')).toBeTruthy();
      rerender(body(content, true, sink));
      expect(screen.queryByText('ElementWindow.empty.journal')).toBeNull();
   });
});
