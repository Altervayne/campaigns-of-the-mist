// -- React Imports --
import { useCallback } from 'react';
import { createPortal } from 'react-dom';

// -- Other Library Imports --
import { useStore } from 'zustand';

// -- Component Imports --
import { ElementWindowCardActionsMenu } from '@/components/organisms/element-window/ElementWindowCardActionsMenu';
import { WindowCardEditDialogs } from '@/components/organisms/element-window/WindowCardEditDialogs';
import { BoardCopyStores } from './BoardCopyStores';
import { DrawerEmbedElement } from './DrawerEmbedElement';
import { EmbedUnmountCommit } from './EmbedUnmountCommit';

// -- Hook Imports --
import { useBoardMentionMint } from '@/hooks/board/useBoardMentionMint';
import { useWindowCardEditDialogs } from '@/hooks/elementWindow/useWindowCardEditDialogs';

// -- Utils Imports --
import { readEmbedItem, useEmbedCharacterStore } from '@/lib/board/useEmbedCharacterStore';
import { boardCopyItemType } from '@/lib/elementWindow/boardCopy';
import { writeBoardCopyData } from '@/lib/elementWindow/boardCopyWriter';
import { drawerEmbedSlot } from '@/lib/elementWindow/drawerEmbedKind';

// -- Type Imports --
import type { EmbedSlot } from '@/lib/board/useEmbedCharacterStore';
import type { BoardCopyAddress, BoardCopyItem } from '@/lib/elementWindow/boardCopy';
import type { WindowSize } from '@/lib/elementWindow/elementWindowSize';
import type { BoardStore } from '@/lib/stores/boardStore';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { Card, Tracker } from '@/lib/types/character';

interface BoardEmbedEditorProps {
   address: BoardCopyAddress;
   board: BoardStore | null;
   /** A card or tracker copy. */
   item: BoardCopyItem;
   editing: boolean;
   footprint: WindowSize;
   /** The title-row slot the More actions menu portals into. */
   actionsSlot: HTMLElement | null;
}

/*
 * The live body of a board card or tracker copy: the real element over a private character store seeded from
 * the copy, the same host a selected copy on the board uses. Every edit the store reports is committed as one
 * board command on the owning board, found again on each commit. Both store contexts are overridden, so a
 * tapped mention mints beside the item on its own board and nothing reaches the active tab.
 */
export function BoardEmbedEditor({ address, board, item, editing, footprint, actionsSlot }: BoardEmbedEditorProps) {
   const data = item.content.kind === 'roll-table' ? undefined : item.content.data;
   const slot = drawerEmbedSlot(boardCopyItemType(item.content));
   const onCommit = useCallback((next: unknown) => { writeBoardCopyData(address, next); }, [address]);
   // Only a card or tracker reaches this body; the fallback slot keeps the hook call unconditional.
   const store = useEmbedCharacterStore({ slot: slot ?? 'cards', data, onCommit });
   if (!slot) return null;

   return (
      <BoardCopyStores board={board} character={store}>
         <EmbedElement item={item} store={store} slot={slot} editing={editing} footprint={footprint} actionsSlot={actionsSlot} />
         <EmbedUnmountCommit store={store} slot={slot} onCommit={onCommit} />
      </BoardCopyStores>
   );
}

interface EmbedElementProps {
   item: BoardCopyItem;
   store: CharacterStore;
   slot: EmbedSlot;
   editing: boolean;
   footprint: WindowSize;
   actionsSlot: HTMLElement | null;
}

/** Rendered under the copy's contexts, so the mention and dialog hooks resolve to its board and store. */
function EmbedElement({ item, store, slot, editing, footprint, actionsSlot }: EmbedElementProps) {
   const live = useStore(store, (state) => readEmbedItem(slot, state.character)) as Card | Tracker | undefined;
   const handleMentionClick = useBoardMentionMint(item);
   const dialogs = useWindowCardEditDialogs();
   if (!live) return null;

   const card = slot === 'cards' ? (live as Card) : null;
   return (
      <>
         <DrawerEmbedElement data={live} isEditing={editing} footprint={footprint} onMentionClick={handleMentionClick} />
         {card && actionsSlot && createPortal(
            <ElementWindowCardActionsMenu card={card} locked={false} editDetails={{ onOpen: () => dialogs.open(card), disabled: !editing }} />,
            actionsSlot,
         )}
         {card?.details && <WindowCardEditDialogs dialogs={dialogs} game={card.details.game} />}
      </>
   );
}
