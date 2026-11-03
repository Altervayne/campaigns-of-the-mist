// @vitest-environment jsdom

// -- Library Imports --
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { BoardStore } from '@/lib/stores/boardStore';

/*
 * A tapped mention mints on the board store in context, never on the active board, and a host that provides
 * no board mints nothing: an element window over a board tab must not write to it.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn() }) }));

const activeAddItem = vi.fn(async () => {});
vi.mock('@/lib/board/boardStoreRegistry', () => ({
   getActiveBoardStore: () => ({ getState: () => ({ items: [], actions: { addItem: activeAddItem } }) }),
}));

import { useBoardMentionMint } from './useBoardMentionMint';
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';

const HOST = { x: 10, y: 20, width: 250, height: 600 };
const STATUS = { type: 'status', name: 'Bleeding', tier: 2, raw: 'Bleeding-2' } as const;

function fakeBoard() {
   const addItem = vi.fn(async () => {});
   const store = { getState: () => ({ items: [], actions: { addItem } }) } as unknown as BoardStore;
   return { store, addItem };
}

function mintWith(store: BoardStore | null) {
   const wrapper = ({ children }: { children: ReactNode }) => (
      <ActiveBoardStoreContext.Provider value={store}>{children}</ActiveBoardStoreContext.Provider>
   );
   return renderHook(() => useBoardMentionMint(HOST), { wrapper }).result.current;
}

describe('useBoardMentionMint', () => {
   it('mints beside the host on the board store in context', () => {
      const { store, addItem } = fakeBoard();
      mintWith(store)(STATUS);

      expect(addItem).toHaveBeenCalledTimes(1);
      expect(addItem.mock.calls[0]).toEqual([expect.objectContaining({ kind: 'tracker', x: HOST.x + HOST.width + 24, y: HOST.y })]);
      expect(activeAddItem).not.toHaveBeenCalled();
   });

   it('mints nothing when the context holds no board', () => {
      mintWith(null)(STATUS);
      expect(activeAddItem).not.toHaveBeenCalled();
   });
});
