// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// -- Type Imports --
import type { BoardItem } from '@/lib/types/board';

/*
 * The Open in window action of a selected board copy: it portals into the toolbar slot only for a selected
 * copy on a board while windows can open, opens the window of the owning board's item, and keeps its pointer
 * from reaching the canvas.
 */

const gate = vi.hoisted(() => ({ canOpen: true }));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/elementWindow/useCanOpenElementWindows', () => ({ useCanOpenElementWindows: () => gate.canOpen }));
vi.mock('@/lib/elementWindow/elementWindowGate', () => ({ canHostElementWindowsNow: () => true }));

import { BoardItemWindowButton } from './BoardItemWindowButton';
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { createBoardStore } from '@/lib/stores/boardStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

const trackerItem = (): BoardItem => ({
   id: 'a',
   kind: 'tracker',
   x: 0,
   y: 0,
   width: 10,
   height: 10,
   z: 0,
   content: { kind: 'tracker', mode: 'copy', data: { id: 't', name: 'bleeding', trackerType: 'STATUS', tiers: [] } },
});
const postIt = (): BoardItem => ({ ...trackerItem(), kind: 'post-it', content: { kind: 'post-it', mode: 'copy', data: { id: 'p', text: '' } } });

let slot: HTMLElement;
let board: ReturnType<typeof createBoardStore>;

function renderButton(item: BoardItem, { isSelected = true, withSlot = true } = {}) {
   return render(
      <ActiveBoardStoreContext.Provider value={board}>
         <BoardItemWindowButton item={item} isSelected={isSelected} toolbarSlot={withSlot ? slot : null} />
      </ActiveBoardStoreContext.Provider>,
   );
}

beforeEach(() => {
   gate.canOpen = true;
   useTutorialStore.setState({ activeTutorialId: null });
   useElementWindowStore.getState().actions.closeAll();
   slot = document.createElement('div');
   document.body.appendChild(slot);
   board = createBoardStore();
   board.setState({ boardId: 'board-1', items: { a: trackerItem() } });
});

afterEach(() => {
   cleanup();
   slot.remove();
});

describe('BoardItemWindowButton', () => {
   it('opens the window of the item on its board and flashes it on a second press', () => {
      renderButton(trackerItem());

      fireEvent.click(screen.getByRole('button', { name: 'Common.openInWindow' }));
      expect(useElementWindowStore.getState().windows.map((entry) => [entry.key, entry.label])).toEqual([['boardItem:board-1:a', 'bleeding']]);

      fireEvent.click(screen.getByRole('button', { name: 'Common.openInWindow' }));
      expect(useElementWindowStore.getState().windows).toHaveLength(1);
      expect(useElementWindowStore.getState().flashNonces['boardItem:board-1:a']).toBe(1);
   });

   it('lives in the toolbar slot and stops the pointer before it reaches the canvas', () => {
      const onCanvasPointerDown = vi.fn();
      const { container } = render(
         <div onPointerDown={onCanvasPointerDown}>
            <ActiveBoardStoreContext.Provider value={board}>
               <BoardItemWindowButton item={trackerItem()} isSelected toolbarSlot={slot} />
            </ActiveBoardStoreContext.Provider>
         </div>,
      );

      expect(container.querySelector('button')).toBeNull();
      fireEvent.pointerDown(slot.querySelector('button')!);
      expect(onCanvasPointerDown).not.toHaveBeenCalled();
   });

   it('renders nothing unselected, without a slot, for other kinds, or when windows cannot open', () => {
      const cases: Array<[BoardItem, { isSelected?: boolean; withSlot?: boolean }, boolean]> = [
         [trackerItem(), { isSelected: false }, true],
         [trackerItem(), { withSlot: false }, true],
         [postIt(), {}, true],
         [trackerItem(), {}, false],
      ];
      for (const [item, options, canOpen] of cases) {
         gate.canOpen = canOpen;
         const view = renderButton(item, options);
         expect(slot.querySelector('button')).toBeNull();
         view.unmount();
      }
   });
});
