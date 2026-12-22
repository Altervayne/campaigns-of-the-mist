// @vitest-environment jsdom

// -- Library Imports --
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { flushSync } from 'react-dom';

vi.mock('@/hooks/board/useBoardMentionMint', () => ({ useBoardMentionMint: () => () => {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// -- Local Imports --
import { RollTableItem } from './RollTableItem';
import { listBufferedEdits } from '@/lib/save/bufferedEdits';

// -- Type Imports --
import type { BoardItem, BoardItemContent, RollTableBoardContent } from '@/lib/types/board';

/* One table edited on the board and in its window: a commit from one keeps the edit the other still holds. */

class ResizeObserverStub {
   observe() {}
   unobserve() {}
   disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const table: RollTableBoardContent = { kind: 'roll-table', title: 'Omens', entries: [{ id: 'e1', text: 'Fog', weight: 1 }], display: 'range' };
const onStored = vi.fn<(next: RollTableBoardContent) => void>();

function TwoTables() {
   const [content, setContent] = useState(table);
   const item: BoardItem = { id: 'item-1', kind: 'roll-table', x: 0, y: 0, width: 300, height: 300, z: 0, content };
   const props = {
      item, content, isSelected: true, isEditing: true, onRequestSelect: () => {}, onCacheLastKnown: () => {},
      onContentChange: (next: BoardItemContent) => {
         setContent(next as RollTableBoardContent);
         onStored(next as RollTableBoardContent);
      },
   };
   return <><RollTableItem {...props} /><RollTableItem {...props} /></>;
}

afterEach(cleanup);

describe('RollTableItem draft', () => {
   it.each([[0, 1], [1, 0]])('keeps a title typed in table %i and an entry typed in table %i', (titleAt, entryAt) => {
      render(<TwoTables />);
      fireEvent.change(screen.getAllByDisplayValue('Omens')[titleAt], { target: { value: 'Portents' } });
      fireEvent.change(screen.getAllByDisplayValue('Fog')[entryAt], { target: { value: 'Ravens' } });
      listBufferedEdits().forEach((commit) => flushSync(commit));
      const stored = onStored.mock.lastCall![0];
      expect(stored.title).toBe('Portents');
      expect(stored.entries[0].text).toBe('Ravens');
   });
});
