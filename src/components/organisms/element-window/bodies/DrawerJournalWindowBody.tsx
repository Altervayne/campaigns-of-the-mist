// -- React Imports --
import { useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { JournalItem } from '@/components/organisms/board/items/JournalItem';
import { ElementWindowJournalActions } from '@/components/organisms/element-window/ElementWindowJournalActions';
import { ElementWindowEmptyState } from './ElementWindowEmptyState';

// -- Hook Imports --
import { useDrawerWindowUndoTarget } from '@/hooks/elementWindow/useDrawerWindowUndoTarget';

// -- Store Imports --
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';

// -- Utils Imports --
import { migrateJournalContent } from '@/lib/board/journalContent';
import { getReadonlyEmbedStore } from '@/lib/board/useEmbedCharacterStore';

// -- Type Imports --
import type { DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { BoardItem, BoardItemContent, Journal, JournalBoardContent } from '@/lib/types/board';

interface DrawerJournalWindowBodyProps {
   windowKey: string;
   journal: Journal;
   /** Unlocked and editing the saved item. */
   editing: boolean;
   footprint: WindowSize;
   sink: DrawerItemSink;
   onCommit: (next: unknown) => void;
   /** The title-row slot the page actions menu portals into. */
   actionsSlot: HTMLElement | null;
}

// The body reads its host rect only to place a minted mention tracker; mentions are inert here.
const WINDOW_HOST_RECT: BoardItem = { id: '', kind: 'journal', z: 0, x: 0, y: 0, width: 0, height: 0, content: { kind: 'journal', mode: 'copy', data: { id: '', title: '', pages: [], bookmarks: [] } } };

const noop = () => {};

/**
 * The body of a drawer journal window: the board journal body under the window's own read-only stores, so
 * nothing reaches the active tab and a tapped mention does nothing. Locked, the journal pages and reads;
 * unlocked, it edits the saved item, every commit going to the window's sink. The page position stays in
 * the window across lock and unlock, and the journal's own buffers flush on the falling edge and on unmount.
 */
export function DrawerJournalWindowBody({ windowKey, journal, editing, footprint, sink, onCommit, actionsSlot }: DrawerJournalWindowBodyProps) {
   const { t } = useTranslation();
   const [controlsSlot, setControlsSlot] = useState<HTMLElement | null>(null);
   useDrawerWindowUndoTarget(windowKey, sink, noop, editing);

   const content = useMemo<JournalBoardContent>(() => ({ kind: 'journal', mode: 'copy', data: journal }), [journal]);
   const handleContentChange = useCallback((next: BoardItemContent) => {
      if (next.kind === 'journal') onCommit(next.data);
   }, [onCommit]);
   const hasNoText = useMemo(() => migrateJournalContent(journal).pages.every((page) => !page.text.trim()), [journal]);
   const isEmpty = hasNoText && !editing;

   return (
      <ActiveCharacterStoreContext.Provider value={getReadonlyEmbedStore('NEUTRAL')}>
         <ActiveBoardStoreContext.Provider value={null}>
            <div
               className="relative shrink-0 overflow-hidden rounded-lg border-2 border-card-border bg-paper-background text-paper-foreground"
               style={{ width: footprint.width, height: footprint.height }}
            >
               <JournalItem
                  item={WINDOW_HOST_RECT}
                  content={content}
                  isSelected={editing}
                  isEditing={editing}
                  toolbarSlot={controlsSlot}
                  sideSlot={null}
                  toolbarControlClassName="size-7"
                  bookmarkMode="popover"
                  onMentionClick={noop}
                  onContentChange={handleContentChange}
                  onRequestSelect={noop}
               />
               {isEmpty && <ElementWindowEmptyState label={t('ElementWindow.empty.journal')} />}
            </div>
            {editing && actionsSlot && createPortal(<ElementWindowJournalActions onSlot={setControlsSlot} />, actionsSlot)}
         </ActiveBoardStoreContext.Provider>
      </ActiveCharacterStoreContext.Provider>
   );
}
