// -- React Imports --
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Icon Imports --
import { FileText } from 'lucide-react';

// -- Component Imports --
import { DrawerItemWindowBody } from './bodies/DrawerItemWindowBody';
import { DrawerItemWindowBanner } from './DrawerItemWindowBanner';
import { DrawerItemWindowFooter } from './DrawerItemWindowFooter';
import { ElementWindowFrame } from './ElementWindowFrame';
import type { ElementWindowShellProps } from './ElementWindowFrame';

// -- Hook Imports --
import { useDrawerItemSink } from '@/hooks/elementWindow/useDrawerItemSink';
import { useDrawerItemWindowSource } from '@/hooks/elementWindow/useDrawerItemWindowSource';
import { useUpdatedChip } from '@/hooks/elementWindow/useUpdatedChip';
import { useWorkingCopy } from '@/hooks/elementWindow/useWorkingCopy';

// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';
import { folderPathNames, getDrawerFolderTreeVersion, subscribeDrawerFolderTree } from '@/lib/drawer/drawerFolderTree';
import { cardHeaderTintClass, drawerEmbedSlot, hasDrawerWindowBody } from '@/lib/elementWindow/drawerEmbedKind';
import { drawerItemWindowGeometry } from '@/lib/elementWindow/elementWindowSize';
import { readWindowCardDisplay, stripWindowDisplayState } from '@/lib/elementWindow/windowDisplayState';
import { revealDrawerItem } from '@/lib/portals/revealDrawerItem';
import { getItemTypeIconComponent } from '@/lib/utils/drawer-icons';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { ElementWindowHandoff } from '@/lib/stores/elementWindowStore';
import type { WindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import type { Card } from '@/lib/types/character';
import type { DrawerItemContent } from '@/lib/types/drawer';

interface DrawerItemWindowProps {
   windowKey: string;
   itemId: string;
   /** The name the window was opened with, shown until the row loads. */
   label: string;
   /** Set when the window was re-bound here from another kind of record: it opens unlocked, at that size. */
   handoff: ElementWindowHandoff | null;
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
 * the saved item, under the Editing banner. All writes go through one sink per row, and the window's display
 * state stays here. A row edited elsewhere while locked raises the Updated chip until the next press in the
 * window. A missing row turns the window into a read-only tombstone that can only be copied or closed. Make
 * a working copy re-addresses the window to the new row, unlocked; the window stays mounted, so it keeps its
 * place on screen.
 */
export function DrawerItemWindow({ windowKey, itemId, label, handoff, shell }: DrawerItemWindowProps) {
   const { t } = useTranslation();
   const sink = useDrawerItemSink(itemId);
   const { status, item, externalChange } = useDrawerItemWindowSource(itemId, sink);

   const [unlocked, setUnlocked] = useState(handoff?.unlocked ?? false);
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
   const hasBody = item !== null && hasDrawerWindowBody(item.type);
   // Only a type with a body can be edited; the padlock does nothing for the others.
   const editing = unlocked && status === 'live' && hasBody;
   // Right after a rebind the last row stays until the new one is read; no body renders meanwhile, so the
   // old body's closing flushes reach the old row's sink.
   const bound = item && item.id === itemId ? item : null;
   const { updated, clear: clearUpdated } = useUpdatedChip(externalChange, !editing);
   const makeCopy = useWorkingCopy(windowKey, () => setUnlocked(true));

   // The last value sent to the sink shows until a fresher row is read.
   const content = pending && pending.basis === item ? pending.content : item?.content;
   const display = localDisplay ?? readWindowCardDisplay(content);
   const viewport = { width: window.innerWidth, height: window.innerHeight };
   // Until the row loads, a handed-off window keeps its size, so its seeded position is clamped against the
   // window it was rather than a card-sized one.
   const geometry = !item && handoff?.rect
      ? { footprint: null, size: { width: handoff.rect.width, height: handoff.rect.height } }
      : drawerItemWindowGeometry(item?.type ?? null, content, display, { banner: editing || tombstoned, footer: true }, viewport);

   const copy = () => {
      if (!item || !content) return;
      makeCopy({ content: stripWindowDisplayState(item.type, content, item.content), parentFolderId: parentId });
   };
   const findInDrawer = () => {
      void revealDrawerItem(itemId, { onMissing: () => toast.error(t('Notifications.drawer.itemNotInDrawer')) });
   };

   return (
      <ElementWindowFrame
         {...shell}
         onFocus={() => {
            clearUpdated();
            shell.onFocus();
         }}
         width={geometry.size.width}
         height={geometry.persistKey ? geometry.size.height : undefined}
         fixedSize={geometry.persistKey ? undefined : geometry.size}
         persistKey={geometry.persistKey}
         fillBody={geometry.persistKey !== undefined}
         title={name ?? label}
         kindIcon={item ? getItemTypeIconComponent(item.type) : FileText}
         cardClassName={item && content && drawerEmbedSlot(item.type) === 'cards' ? cardHeaderTintClass(content as Card) : undefined}
         record={tombstoned ? 'sourceRemoved' : 'saved'}
         updated={updated && !tombstoned}
         moreActions={tombstoned ? undefined : <span ref={setActionsSlot} className="contents" />}
         modeActive={editing}
         onModeToggle={hasBody ? () => setUnlocked((value) => !value) : undefined}
         owner={{ kind: 'drawer', path }}
         onFindInDrawer={tombstoned ? undefined : findInDrawer}
         loading={status === 'loading'}
         banner={<DrawerItemWindowBanner tombstoned={tombstoned} editing={editing} />}
         footer={<DrawerItemWindowFooter tombstoned={tombstoned} copyDisabled={!content} onCopy={copy} onClose={shell.onClose} />}
      >
         {bound && content && (
            <DrawerItemWindowBody
               // A re-addressed window starts a fresh body, so an edit session never spans two rows.
               key={bound.id}
               windowKey={windowKey}
               type={bound.type}
               content={content}
               editing={editing}
               display={display}
               onDisplayChange={onDisplayChange}
               footprint={geometry.footprint}
               sink={sink}
               onCommit={onCommit}
               actionsSlot={actionsSlot}
            />
         )}
      </ElementWindowFrame>
   );
}
