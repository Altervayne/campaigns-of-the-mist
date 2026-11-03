// -- React Imports --
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Icon Imports --
import { Copy, FileText, Pencil } from 'lucide-react';

// -- Component Imports --
import { Button } from '@/components/ui/button';
import { DrawerEmbedWindowBody } from './bodies/DrawerEmbedWindowBody';
import { ElementWindowBanner } from './ElementWindowBanner';
import { ElementWindowFooter } from './ElementWindowFooter';
import { ElementWindowFrame } from './ElementWindowFrame';
import type { ElementWindowShellProps } from './ElementWindowFrame';

// -- Hook Imports --
import { useDrawerItemWindowSource } from '@/hooks/elementWindow/useDrawerItemWindowSource';

// -- Store Imports --
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { getItem } from '@/lib/drawer/drawerRepository';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { folderPathNames, getDrawerFolderTreeVersion, subscribeDrawerFolderTree } from '@/lib/drawer/drawerFolderTree';
import { createDrawerItemSink } from '@/lib/elementWindow/drawerItemSink';
import { cardHeaderTintClass, drawerEmbedSlot } from '@/lib/elementWindow/drawerEmbedKind';
import { drawerEmbedFootprint, elementWindowOpeningSize, elementWindowSize } from '@/lib/elementWindow/elementWindowSize';
import { readWindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import { revealDrawerItem } from '@/lib/portals/revealDrawerItem';
import { getItemTypeIconComponent } from '@/lib/utils/drawer-icons';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { WindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import type { Card } from '@/lib/types/character';
import type { DrawerItemContent } from '@/lib/types/drawer';

interface DrawerItemWindowProps {
   windowKey: string;
   itemId: string;
   /** The name the window was opened with, shown until the row loads. */
   label: string;
   shell: ElementWindowShellProps;
}

/** A value sent to the sink, valid only against the row it was edited from. */
interface PendingContent {
   basis: DrawerItemRecord | null;
   content: DrawerItemContent;
}

function sameDisplay(a: WindowCardDisplay, b: WindowCardDisplay): boolean {
   return a.isFlipped === b.isFlipped && a.viewMode === b.viewMode && a.expanded === b.expanded;
}

/*
 * The window of a saved drawer item. It opens LOCKED and view-only; the padlock unlocks in-place editing of
 * the saved item, under the Editing banner. All writes go through one sink per window, and the window's
 * display state stays here. A missing row turns the window into a read-only tombstone. Cards and trackers
 * have a body; other item types show the frame alone.
 */
export function DrawerItemWindow({ windowKey, itemId, label, shell }: DrawerItemWindowProps) {
   const { t } = useTranslation();
   const [sink] = useState(() => createDrawerItemSink({
      itemId,
      readStored: getItem,
      execute: (id, content) => useDrawerStore.getState().actions.updateItem(id, content),
   }));
   const { status, item } = useDrawerItemWindowSource(itemId, sink);

   const [unlocked, setUnlocked] = useState(false);
   const [localDisplay, setLocalDisplay] = useState<WindowCardDisplay | null>(null);
   const [pending, setPending] = useState<PendingContent | null>(null);
   const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);

   const itemRef = useRef(item);
   useEffect(() => { itemRef.current = item; });

   const onCommit = useCallback((next: unknown) => {
      setPending({ basis: itemRef.current, content: next as DrawerItemContent });
      void sink.commit(next);
   }, [sink]);
   const onDisplayChange = useCallback((next: WindowCardDisplay) => {
      setLocalDisplay((current) => (current && sameDisplay(current, next) ? current : next));
   }, []);

   const name = item?.name;
   useEffect(() => {
      if (name) useElementWindowStore.getState().actions.setLabel(windowKey, name);
   }, [windowKey, name]);

   // Re-render on every folder-tree rebuild, so a rename or move updates the owner path.
   useSyncExternalStore(subscribeDrawerFolderTree, getDrawerFolderTreeVersion);
   const parentId = item && item.parentFolderId !== DRAWER_ROOT_PARENT_ID ? item.parentFolderId : null;
   const path = item ? folderPathNames(parentId) : [];

   const tombstoned = status === 'tombstoned';
   const slot = item ? drawerEmbedSlot(item.type) : null;
   // Only a type with a body can be edited; the padlock does nothing for the others.
   const editing = unlocked && status === 'live' && slot !== null;
   // The last value sent to the sink shows until a fresher row is read.
   const content = pending && pending.basis === item ? pending.content : item?.content;
   const display = localDisplay ?? readWindowCardDisplay(content);
   const footprint = item && slot && content ? drawerEmbedFootprint(item.type, content, display) : null;

   const viewport = { width: window.innerWidth, height: window.innerHeight };
   const size = footprint
      ? elementWindowSize(footprint, { banner: editing, footer: true }, viewport)
      : elementWindowOpeningSize({ kind: 'drawerItem', itemId }, viewport);

   const findInDrawer = () => {
      void revealDrawerItem(itemId, { onMissing: () => toast.error(t('Notifications.drawer.itemNotInDrawer')) });
   };

   return (
      <ElementWindowFrame
         {...shell}
         width={size.width}
         fixedSize={size}
         title={name ?? label}
         kindIcon={item ? getItemTypeIconComponent(item.type) : FileText}
         cardClassName={slot === 'cards' && content ? cardHeaderTintClass(content as Card) : undefined}
         record={tombstoned ? 'sourceRemoved' : 'saved'}
         moreActions={<span ref={setActionsSlot} className="contents" />}
         modeActive={editing}
         onModeToggle={slot ? () => setUnlocked((value) => !value) : undefined}
         owner={{ kind: 'drawer', path }}
         onFindInDrawer={findInDrawer}
         loading={status === 'loading'}
         banner={editing && <ElementWindowBanner icon={Pencil} title={t('ElementWindow.banner.editingSaved')} />}
         footer={(
            <ElementWindowFooter>
               <Button disabled>
                  <Copy />
                  {t('ElementWindow.makeWorkingCopy')}
               </Button>
            </ElementWindowFooter>
         )}
      >
         {item && slot && content && footprint && (
            <DrawerEmbedWindowBody
               windowKey={windowKey}
               type={item.type}
               slot={slot}
               content={content}
               editing={editing}
               display={display}
               onDisplayChange={onDisplayChange}
               footprint={footprint}
               sink={sink}
               onCommit={onCommit}
               actionsSlot={actionsSlot}
            />
         )}
      </ElementWindowFrame>
   );
}
