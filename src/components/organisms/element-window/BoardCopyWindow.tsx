// -- React Imports --
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { FileText } from 'lucide-react';

// -- Component Imports --
import { BoardCopyWindowBody } from './bodies/BoardCopyWindowBody';
import { DrawerItemWindowBanner } from './DrawerItemWindowBanner';
import { DrawerItemWindowFooter } from './DrawerItemWindowFooter';
import { ElementWindowFrame } from './ElementWindowFrame';
import type { ElementWindowShellProps } from './ElementWindowFrame';

// -- Hook Imports --
import { useBoardCopySource } from '@/hooks/elementWindow/useBoardCopySource';
import { useBoardWindowUndoTarget } from '@/hooks/elementWindow/useBoardWindowUndoTarget';
import { useWorkingCopy } from '@/hooks/elementWindow/useWorkingCopy';

// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { boardCopyItemType, boardCopyName, boardCopySaveContent } from '@/lib/elementWindow/boardCopy';
import { cardHeaderTintClass, drawerEmbedSlot } from '@/lib/elementWindow/drawerEmbedKind';
import { drawerItemWindowGeometry } from '@/lib/elementWindow/elementWindowSize';
import { readWindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import { getItemTypeIconComponent } from '@/lib/utils/drawer-icons';

// -- Type Imports --
import type { BoardCopyAddress } from '@/lib/elementWindow/boardCopy';
import type { Card } from '@/lib/types/character';
import type { DrawerItemContent } from '@/lib/types/drawer';

interface BoardCopyWindowProps {
   windowKey: string;
   address: BoardCopyAddress;
   /** The name the window was opened with, shown until the item is read. */
   label: string;
   shell: ElementWindowShellProps;
}

const noop = () => {};

/*
 * The window of a card, tracker, journal or roll table on a board, bound to that board's real store: an edit
 * here is a command on the board, with the same autosave and the same undo history, whichever tab is active.
 * It opens in view mode; the pencil shows the edit fields. When the item leaves the board the window becomes
 * a read-only tombstone of its last content, offering Save a copy or Close, and it turns live again if the
 * item comes back.
 */
export function BoardCopyWindow({ windowKey, address, label, shell }: BoardCopyWindowProps) {
   const { t } = useTranslation();
   const { board, item, tombstoned, boardName } = useBoardCopySource(address);
   const [editing, setEditing] = useState(false);
   const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);

   useBoardWindowUndoTarget(windowKey, address.boardId, !tombstoned);
   const makeCopy = useWorkingCopy(windowKey, noop);

   const name = item ? boardCopyName(item, t) : label;
   useEffect(() => {
      useElementWindowStore.getState().actions.setLabel(windowKey, name);
   }, [windowKey, name]);

   const type = item ? boardCopyItemType(item.content) : null;
   const inner = item && item.content.kind !== 'roll-table' ? item.content.data : undefined;
   const viewport = { width: window.innerWidth, height: window.innerHeight };
   const geometry = drawerItemWindowGeometry(type, inner as DrawerItemContent | undefined, readWindowCardDisplay(inner), { banner: tombstoned, footer: tombstoned }, viewport);

   const copy = () => {
      if (item) makeCopy({ content: boardCopySaveContent(item.content) as DrawerItemContent, parentFolderId: null });
   };

   return (
      <ElementWindowFrame
         {...shell}
         width={geometry.size.width}
         height={geometry.persistKey ? geometry.size.height : undefined}
         fixedSize={geometry.persistKey ? undefined : geometry.size}
         persistKey={geometry.persistKey}
         fillBody={geometry.persistKey !== undefined}
         title={name}
         kindIcon={type ? getItemTypeIconComponent(type) : FileText}
         cardClassName={type && drawerEmbedSlot(type) === 'cards' ? cardHeaderTintClass(inner as Card) : undefined}
         record={tombstoned ? 'sourceRemoved' : 'copy'}
         moreActions={tombstoned ? undefined : <span ref={setActionsSlot} className="contents" />}
         modeActive={editing}
         onModeToggle={() => setEditing((value) => !value)}
         owner={{ kind: 'board', name: boardName.trim() || t('Tabs.untitledBoard') }}
         banner={<DrawerItemWindowBanner tombstoned={tombstoned} editing={false} />}
         footer={tombstoned ? <DrawerItemWindowFooter tombstoned copyDisabled={!item} onCopy={copy} onClose={shell.onClose} /> : undefined}
      >
         {item && (
            <BoardCopyWindowBody
               // The tombstone mounts a fresh body: the live one unmounts first and flushes its buffers to the board.
               key={tombstoned ? 'tombstone' : 'live'}
               address={address}
               board={board ?? null}
               item={item}
               readOnly={tombstoned}
               editing={editing}
               footprint={geometry.footprint}
               actionsSlot={actionsSlot}
            />
         )}
      </ElementWindowFrame>
   );
}
