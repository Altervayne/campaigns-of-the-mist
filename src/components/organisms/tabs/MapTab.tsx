// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { TabShell } from './TabShell';
import { CloseTabDialog } from '@/components/organisms/dialogs/CloseTabDialog';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';
import { useTabManagerActions, useTabManagerStore } from '@/lib/character/tabManagerStore';

// -- Constants --
import { MAP_VISUAL } from '@/lib/constants/gameVisuals';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { OpenTab } from '@/lib/character/tabManagerStore';

/**
 * A map tab. Maps use a singleton store (only the active map is resident), so the label reads the live
 * name when this map is the active one and falls back to the tab's denormalized title otherwise. It
 * shows a map glyph rather than a game crest.
 *
 * A SAVED map (a MAP drawer item references its root) parks silently on close. An UNSAVED map with content
 * (or a mid-import one) warns first via the shared close-tab dialog; an untouched empty one discards silently.
 *
 * @param props.tab - The tab descriptor (its `id` is the map id).
 * @param props.isActive - Whether this tab is the active one (drives the highlight).
 */
export function MapTab({ tab, isActive }: { tab: OpenTab; isActive: boolean }) {
   const { t } = useTranslation();
   const { setActiveTab, closeTab, requestCloseTab, cancelCloseTab } = useTabManagerActions();
   const liveName = useMapStore((state) => (state.activeMapId === tab.id ? state.map?.name : undefined));

   const name = liveName ?? tab.title;
   const label = name && name.trim().length > 0 ? name : t('Tabs.untitledMap');

   const isCloseDialogOpen = useTabManagerStore((state) => state.pendingCloseTabId === tab.id);

   const MapIcon = MAP_VISUAL.Icon;
   const icon = (
      <span
         aria-hidden
         className={cn('flex size-7 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ring-white/25', MAP_VISUAL.gradient)}
      >
         <MapIcon className="h-4 w-4 text-white" />
      </span>
   );

   return (
      <>
         <TabShell
            tabId={tab.id}
            label={label}
            leadingIcon={icon}
            isActive={isActive}
            onActivate={() => setActiveTab(tab.id)}
            onRequestClose={() => { void requestCloseTab(tab.id); }}
         />
         <CloseTabDialog
            isOpen={isCloseDialogOpen}
            onOpenChange={(open) => { if (!open) cancelCloseTab(); }}
            name={label}
            onConfirm={() => closeTab(tab.id)}
         />
      </>
   );
}
