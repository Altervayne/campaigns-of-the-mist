// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

class ResizeObserverStub {
   observe() {}
   unobserve() {}
   disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

// -- Local Imports --
import { ChallengeCard } from '@/components/organisms/cards/ChallengeCard';
import { InteractiveEmbed } from '@/components/organisms/board/items/InteractiveEmbed';
import { BoardCopyWindowBody } from '@/components/organisms/element-window/bodies/BoardCopyWindowBody';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { emptyChallengeDetails } from '@/lib/utils/character';
import { flushAll } from './flushAll';
import { WORKSPACE_KINDS } from './registry';

// -- Type Imports --
import type { BoardCopyItem } from '@/lib/elementWindow/boardCopy';
import type { BoardItem, BoardItemContent, Journal } from '@/lib/types/board';
import type { Card, LegendsChallengeDetails } from '@/lib/types/character';

/*
 * A board copy edited on the board and in its element window at once. Both write the whole copy, so the second
 * commit must build on what the first one stored.
 */

const card: Card = {
   id: 'c1', title: 'Marrow-Hag', isFlipped: false, cardType: 'CHALLENGE_CARD',
   details: { ...(emptyChallengeDetails('LEGENDS') as LegendsChallengeDetails), flavor: 'Old flavor.', limits: [{ id: 'l1', name: 'Fear', tier: 3 }] },
};
const journal: Journal = { id: 'j1', title: 'Log', pages: [{ id: 'p1', text: 'Day nine.' }], bookmarks: [] };
const box = { x: 0, y: 0, width: 250, height: 600, z: 0 };
const items = [
   { id: 'card-item', kind: 'card', ...box, content: { kind: 'card', mode: 'copy', data: card } },
   { id: 'journal-item', kind: 'journal', ...box, content: { kind: 'journal', mode: 'copy', data: journal } },
] as BoardItem[];

const board = () => getOrCreateBoardInstance('board-1');
const useItem = (id: string) => board()((state) => state.items[id]) as BoardCopyItem;

function CopyWindow({ id }: { id: string }) {
   return <BoardCopyWindowBody address={{ kind: 'boardItem', boardId: 'board-1', itemId: id }} board={board()} item={useItem(id)} readOnly={false} editing footprint={{ width: 250, height: 600 }} actionsSlot={null} />;
}

function CardOnBoard() {
   const { content } = useItem('card-item') as { content: BoardItemContent & { data: Card } };
   return (
      <InteractiveEmbed
         slot="cards" data={content.data} isSelected toolbarSlot={document.body}
         onCommit={(data) => { void board().getState().actions.updateItemContent('card-item', { ...content, data } as BoardItemContent); }}
         render={(data) => <ChallengeCard card={data as Card} isEditing isBoardEmbed />}
      />
   );
}

const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const storedData = async <T,>(id: string) => ((await loadBoard('board-1'))!.items.find((item) => item.id === id)!.content as unknown as { data: T }).data;
const FLAVOR = 'Common.whatThePlayersSee';

beforeEach(async () => {
   await Promise.all([drawerDatabase.boards.clear(), drawerDatabase.boardItems.clear()]);
   await importBoard({ id: 'board-1', name: 'Docks', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1, items });
   await WORKSPACE_KINDS.board.hydrate('board-1');
});

afterEach(async () => {
   cleanup();
   WORKSPACE_KINDS.board.dispose('board-1');
   await Promise.all([drawerDatabase.boards.clear(), drawerDatabase.boardItems.clear()]);
});

describe('flushAll with a board copy open in a window', () => {
   it.each([['on the board', 0], ['in the window', 1]])('keeps one edit typed %s', async (_place, index) => {
      render(<><CardOnBoard /><CopyWindow id="card-item" /></>);
      type(screen.getAllByPlaceholderText(FLAVOR)[index], 'Bound to the reeds.');

      expect(await flushAll()).toEqual([]);
      expect(((await storedData<Card>('card-item')).details as LegendsChallengeDetails).flavor).toBe('Bound to the reeds.');
   });

   it.each([['on the board', 0, 1], ['in the window', 1, 0]])('keeps a limit typed %s and a flavor typed in the other', async (_place, limitAt, flavorAt) => {
      render(<><CardOnBoard /><CopyWindow id="card-item" /></>);
      type(screen.getAllByDisplayValue('Fear')[limitAt], 'Dread');
      type(screen.getAllByPlaceholderText(FLAVOR)[flavorAt], 'Bound to the reeds.');

      expect(await flushAll()).toEqual([]);
      const details = (await storedData<Card>('card-item')).details as LegendsChallengeDetails;
      expect([details.limits[0].name, details.flavor]).toEqual(['Dread', 'Bound to the reeds.']);
   });

   it.each([[0, 1], [1, 0]])('keeps a journal title typed in body %i and a page typed in body %i', async (titleAt, pageAt) => {
      render(<><CopyWindow id="journal-item" /><CopyWindow id="journal-item" /></>);
      type(screen.getAllByDisplayValue('Log')[titleAt], 'Ledger');
      type(screen.getAllByPlaceholderText('BoardView.journalPlaceholder')[pageAt], 'Day ten.');

      expect(await flushAll()).toEqual([]);
      const stored = await storedData<Journal>('journal-item');
      expect([stored.title, stored.pages[0].text]).toEqual(['Ledger', 'Day ten.']);
   });
});
