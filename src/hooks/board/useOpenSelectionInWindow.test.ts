// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/elementWindow/elementWindowGate', () => ({ canHostElementWindowsNow: () => true }));

import { useOpenSelectionInWindow } from './useOpenSelectionInWindow';
import { createBoardStore } from '@/lib/stores/boardStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

// -- Type Imports --
import type { BoardItem } from '@/lib/types/board';

/* The board action opens the one selected copy in a window and ignores any other selection. */

const tableItem = (id: string): BoardItem => ({
   id,
   kind: 'roll-table',
   x: 0,
   y: 0,
   width: 10,
   height: 10,
   z: 0,
   content: { kind: 'roll-table', title: 'Threats', entries: [] },
});
const postIt = (): BoardItem => ({ ...tableItem('p'), kind: 'post-it', content: { kind: 'post-it', mode: 'copy', data: { id: 'p', text: '' } } });

const keys = () => useElementWindowStore.getState().windows.map((entry) => entry.key);

function run(selected: string[]) {
   const board = createBoardStore();
   board.setState({ boardId: 'board-1', items: { a: tableItem('a'), b: tableItem('b'), p: postIt() }, selectedIds: new Set(selected) });
   renderHook(() => useOpenSelectionInWindow(board)).result.current();
}

beforeEach(() => {
   useTutorialStore.setState({ activeTutorialId: null });
   useElementWindowStore.getState().actions.closeAll();
});

afterEach(cleanup);

describe('useOpenSelectionInWindow', () => {
   it('opens the selected copy on its board', () => {
      run(['a']);
      expect(keys()).toEqual(['boardItem:board-1:a']);
   });

   it('does nothing for no selection, several items, or an item without a window', () => {
      run([]);
      run(['a', 'b']);
      run(['p']);
      expect(keys()).toEqual([]);
   });
});
