// -- React Imports --
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { FileText } from 'lucide-react';

// -- Component Imports --
import { LiveElementWindowBody } from './bodies/LiveElementWindowBody';
import { DrawerItemWindowBanner } from './DrawerItemWindowBanner';
import { DrawerItemWindowFooter } from './DrawerItemWindowFooter';
import { ElementWindowFrame } from './ElementWindowFrame';
import type { ElementWindowShellProps } from './ElementWindowFrame';

// -- Hook Imports --
import { useLiveElementSource } from '@/hooks/elementWindow/useLiveElementSource';
import { useLiveWindowUndoTarget } from '@/hooks/elementWindow/useLiveWindowUndoTarget';
import { useWorkingCopy } from '@/hooks/elementWindow/useWorkingCopy';

// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { embedGame, getReadonlyEmbedStore } from '@/lib/board/useEmbedCharacterStore';
import { cardHeaderTintClass } from '@/lib/elementWindow/drawerEmbedKind';
import { EMBEDDED_CARD_SIZE } from '@/lib/board/embedDrawerItem';
import { elementWindowSize, liveElementFootprint } from '@/lib/elementWindow/elementWindowSize';
import { isLiveJournal, isLiveTracker, liveElementItemType, liveElementName, trackerHeaderTintClass } from '@/lib/elementWindow/liveElement';
import { getItemTypeIconComponent } from '@/lib/utils/drawer-icons';

// -- Type Imports --
import type { LiveElement, LiveElementAddress } from '@/lib/elementWindow/liveElement';
import type { DrawerItemContent, GameSystem } from '@/lib/types/drawer';

interface LiveElementWindowProps {
   windowKey: string;
   address: LiveElementAddress;
   /** The name the window was opened with, shown until the element is read. */
   label: string;
   shell: ElementWindowShellProps;
}

const noop = () => {};

function kindTintClass(element: LiveElement, game: GameSystem | undefined): string | undefined {
   if (isLiveJournal(element)) return undefined;
   if (isLiveTracker(element)) return trackerHeaderTintClass(element.trackerType, game);
   return cardHeaderTintClass(element);
}

/*
 * The window of a card, tracker or journal of an open character, bound to that character's real store: an
 * edit here is an edit on the sheet, with the same autosave and the same undo history, whichever tab is
 * active. It opens in view mode; the pencil shows the edit fields like the sheet's edit mode. When the
 * element leaves the character the window becomes a read-only tombstone of its last content, offering Save
 * a copy or Close, and it turns live again if the element comes back.
 */
export function LiveElementWindow({ windowKey, address, label, shell }: LiveElementWindowProps) {
   const { t } = useTranslation();
   const { instance, element, tombstoned, ownerName, game } = useLiveElementSource(address);
   const [editing, setEditing] = useState(false);
   const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);

   useLiveWindowUndoTarget(windowKey, address.characterId, !tombstoned);
   const makeCopy = useWorkingCopy(windowKey, noop);

   const name = element ? liveElementName(element, t) : label;
   useEffect(() => {
      useElementWindowStore.getState().actions.setLabel(windowKey, name);
   }, [windowKey, name]);

   const viewport = { width: window.innerWidth, height: window.innerHeight };
   const footprint = element ? liveElementFootprint(element) : EMBEDDED_CARD_SIZE;
   const size = elementWindowSize(footprint, { banner: tombstoned, footer: tombstoned }, viewport);
   // A removed element renders over the shared read-only host store, so nothing it does reaches a character.
   const bodyStore = tombstoned || !instance ? getReadonlyEmbedStore(game ?? (element ? embedGame(element) : 'NEUTRAL')) : instance;

   const copy = () => {
      if (element) makeCopy({ content: element as DrawerItemContent, parentFolderId: null });
   };

   return (
      <ElementWindowFrame
         {...shell}
         width={size.width}
         fixedSize={size}
         title={name}
         kindIcon={element ? getItemTypeIconComponent(liveElementItemType(element)) : FileText}
         cardClassName={element ? kindTintClass(element, game) : undefined}
         record={tombstoned ? 'sourceRemoved' : 'live'}
         moreActions={tombstoned ? undefined : <span ref={setActionsSlot} className="contents" />}
         modeActive={editing}
         onModeToggle={() => setEditing((value) => !value)}
         owner={{ kind: 'sheet', name: ownerName }}
         banner={<DrawerItemWindowBanner tombstoned={tombstoned} editing={false} />}
         footer={tombstoned ? <DrawerItemWindowFooter tombstoned copyDisabled={!element} onCopy={copy} onClose={shell.onClose} /> : undefined}
      >
         {element && (
            <LiveElementWindowBody
               // The tombstone mounts a fresh body: the live one unmounts first and flushes its buffers to the owner.
               key={tombstoned ? 'tombstone' : 'live'}
               characterId={address.characterId}
               instance={bodyStore}
               element={element}
               readOnly={tombstoned}
               editing={editing}
               footprint={footprint}
               actionsSlot={actionsSlot}
            />
         )}
      </ElementWindowFrame>
   );
}
