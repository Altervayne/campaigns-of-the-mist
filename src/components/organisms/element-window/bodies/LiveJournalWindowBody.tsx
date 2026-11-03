// -- React Imports --
import { useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { JournalItem } from '@/components/organisms/board/items/JournalItem';
import { ElementWindowJournalActions } from '@/components/organisms/element-window/ElementWindowJournalActions';
import { ElementWindowEmptyState } from './ElementWindowEmptyState';
import { LiveElementStores } from './LiveElementStores';

// -- Hook Imports --
import { useSheetMentionCreate } from '@/hooks/character-sheet/useSheetMentionCreate';

// -- Store Imports --
import { peekInstance } from '@/lib/character/characterStoreRegistry';

// -- Utils Imports --
import { migrateJournalContent } from '@/lib/board/journalContent';

// -- Type Imports --
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { BoardItem, BoardItemContent, Journal, JournalBoardContent } from '@/lib/types/board';

interface LiveJournalWindowBodyProps {
   characterId: string;
   /** The owning character's store, or a read-only host store for a removed journal. */
   instance: CharacterStore;
   journal: Journal;
   /** A removed journal: it pages and reads, writes nothing, and its mentions are inert. */
   readOnly: boolean;
   /** The pencil is pressed: pages are editable and the page actions show in More actions. */
   editing: boolean;
   footprint: WindowSize;
   /** The title-row slot the page actions menu portals into. */
   actionsSlot: HTMLElement | null;
}

// The body reads its host rect only to place a board-minted tracker; mentions here go to the character.
const WINDOW_HOST_RECT: BoardItem = { id: '', kind: 'journal', z: 0, x: 0, y: 0, width: 0, height: 0, content: { kind: 'journal', mode: 'copy', data: { id: '', title: '', pages: [], bookmarks: [] } } };

const noop = () => {};

/**
 * The body of a live journal window: the board journal body over the owning character's store, the same
 * one the sheet journal uses. Every page edit lands on the owner's journal; the owner is looked up again on
 * each commit, so a flush after the character closed is dropped. A tapped mention creates or raises on the
 * owner.
 */
export function LiveJournalWindowBody({ instance, ...rest }: LiveJournalWindowBodyProps) {
   return (
      <LiveElementStores instance={instance}>
         <LiveJournal {...rest} />
      </LiveElementStores>
   );
}

/** Rendered under the owner's store, so the mention handler resolves to it. */
function LiveJournal({ characterId, journal, readOnly, editing: editingProp, footprint, actionsSlot }: Omit<LiveJournalWindowBodyProps, 'instance'>) {
   const { t } = useTranslation();
   const [controlsSlot, setControlsSlot] = useState<HTMLElement | null>(null);
   const handleMentionClick = useSheetMentionCreate();
   const editing = editingProp && !readOnly;

   const content = useMemo<JournalBoardContent>(() => ({ kind: 'journal', mode: 'copy', data: journal }), [journal]);
   const handleContentChange = useCallback((next: BoardItemContent) => {
      if (readOnly || next.kind !== 'journal' || next.mode !== 'copy') return;
      peekInstance(characterId)?.getState().actions.updateJournal(journal.id, next.data);
   }, [characterId, journal.id, readOnly]);
   const hasNoText = useMemo(() => migrateJournalContent(journal).pages.every((page) => !page.text.trim()), [journal]);

   return (
      <>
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
               onMentionClick={readOnly ? noop : handleMentionClick}
               onContentChange={handleContentChange}
               onRequestSelect={noop}
            />
            {hasNoText && !editing && <ElementWindowEmptyState label={t('ElementWindow.empty.journal')} />}
         </div>
         {editing && actionsSlot && createPortal(<ElementWindowJournalActions onSlot={setControlsSlot} />, actionsSlot)}
      </>
   );
}
