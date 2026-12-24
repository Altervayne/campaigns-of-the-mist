// -- React Imports --
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { RollTableItem } from '@/components/organisms/board/items/RollTableItem';
import { ElementWindowEmptyState } from './ElementWindowEmptyState';

// -- Hook Imports --
import { useDrawerWindowUndoTarget } from '@/hooks/elementWindow/useDrawerWindowUndoTarget';

// -- Store Imports --
import { ActiveBoardStoreContext } from '@/lib/board/ActiveBoardStoreContext';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';

// -- Utils Imports --
import { getReadonlyEmbedStore } from '@/lib/board/useEmbedCharacterStore';
import { overlayWindowDisplayState } from '@/lib/elementWindow/windowDisplayState';

// -- Type Imports --
import type { DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import type { BoardItem, BoardItemContent, RollTableBoardContent } from '@/lib/types/board';
import type { RollTableContent } from '@/lib/rolltable/types';

interface DrawerRollTableWindowBodyProps {
   windowKey: string;
   table: RollTableContent;
   /** Unlocked and editing the saved item. */
   editing: boolean;
   sink: DrawerItemSink;
   onCommit: (next: unknown) => void;
}

/** The roll table fields that belong to the window: its layout and roll results. */
type WindowRollState = Pick<RollTableContent, 'display' | 'lastRoll' | 'history'>;

// The body reads its host rect only for the roll cache id and a minted mention; both stay in the window.
const WINDOW_HOST_RECT: BoardItem = { id: '', kind: 'roll-table', z: 0, x: 0, y: 0, width: 0, height: 0, content: { kind: 'roll-table', title: '', entries: [] } };

const noop = () => {};

/**
 * The body of a drawer roll table window: the board roll table body under the window's own read-only stores.
 * Rolls, the history and the display mode live in the window and are never written to the drawer row; the
 * sink takes those fields from the stored row on every commit. Locked, the table rolls and reads; unlocked,
 * entry and title edits go to the sink, one commit per edit session. A tapped mention does nothing.
 */
export function DrawerRollTableWindowBody({ windowKey, table, editing, sink, onCommit }: DrawerRollTableWindowBodyProps) {
   const { t } = useTranslation();
   const [local, setLocal] = useState<WindowRollState>(() => ({ display: table.display, lastRoll: table.lastRoll, history: table.history }));
   useDrawerWindowUndoTarget(windowKey, sink, noop, editing);

   // Stable between renders: the body re-syncs its edit draft whenever this reference changes.
   const content = useMemo<RollTableBoardContent>(
      () => ({ ...overlayWindowDisplayState('ROLL_TABLE', table, local), kind: 'roll-table' }),
      [table, local],
   );

   const handleContentChange = useCallback((next: BoardItemContent) => {
      if (next.kind !== 'roll-table') return;
      const { kind: _kind, ...rest } = next;
      setLocal((current) => (current.display === rest.display ? current : { ...current, display: rest.display }));
      onCommit(rest);
   }, [onCommit]);

   const handleRollSettled = useCallback((_id: string, next: BoardItemContent) => {
      if (next.kind !== 'roll-table') return;
      setLocal((current) => ({ ...current, lastRoll: next.lastRoll, history: next.history }));
   }, []);

   return (
      <ActiveCharacterStoreContext.Provider value={getReadonlyEmbedStore('NEUTRAL')}>
         <ActiveBoardStoreContext.Provider value={null}>
            <div className="relative flex w-full flex-col overflow-hidden rounded-md border border-border">
               <RollTableItem
                  item={WINDOW_HOST_RECT}
                  content={content}
                  isSelected
                  isEditing={editing}
                  onContentChange={handleContentChange}
                  onCacheLastKnown={handleRollSettled}
                  onRequestSelect={noop}
                  onMentionClick={noop}
               />
               {table.entries.length === 0 && !editing && <ElementWindowEmptyState label={t('ElementWindow.empty.rollTable')} />}
            </div>
         </ActiveBoardStoreContext.Provider>
      </ActiveCharacterStoreContext.Provider>
   );
}
